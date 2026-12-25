import { rooms } from "@/components/campus/rooms";
import { rooms as playing } from "../friends/rooms";

/** How many are in each public room, and how many of them are in voice chat. Never who, and nothing about private ones. */
export async function GET(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response(null, { status: 403 });
  const now = Date.now();
  const count = (how: (id: string, now: number) => number) => Object.fromEntries(rooms.map(({ id }) => [id, how(id, now)]));
  return Response.json({ here: count(playing.count), voice: count(playing.voices) }, { headers: { "Cache-Control": "no-store" } });
}
