import { rooms } from "./rooms";
import { whoIs } from "./who";

const LONGEST = 40_000; // letters

/** The body as text, or nothing as soon as it is too long: not everybody says how long it will be. */
async function read(request: Request) {
  const [reader, decoder] = [request.body?.getReader(), new TextDecoder()];
  let text = "";
  for (let part = await reader?.read(); part && !part.done; part = await reader!.read()) {
    text += decoder.decode(part.value, { stream: true });
    if (text.length > LONGEST) return void reader!.cancel();
  }
  return text;
}

/** Whoever knows the school code and has the link is in the room, also in its voice chat. */
export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response(null, { status: 403 });
  const id = request.headers.get("x-study-room") ?? new URL(request.url).searchParams.get("room") ?? ""; // a goodbye can't have headers
  if (Number(request.headers.get("content-length")) > LONGEST) return new Response(null, { status: 413 });
  const text = await read(request);
  if (text === undefined) return new Response(null, { status: 413 });
  let from: unknown;
  try {
    from = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (typeof from === "object" && from && "bye" in from) {
    rooms.leave(id, from.bye);
    return new Response(null, { status: 204 });
  }
  const reply = rooms.hello(id, from, Date.now(), whoIs((name) => request.headers.get(name)));
  return typeof reply === "number" ? new Response(null, { status: reply }) : Response.json(reply, { headers: { "Cache-Control": "private, no-store" } });
}
