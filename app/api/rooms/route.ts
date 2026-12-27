import { type OpenRooms, rooms } from "@/components/campus/rooms";
import { topics } from "../classes/kept";
import { refused } from "../friends/code";
import { rooms as playing } from "../friends/rooms";

/** The rooms somebody made for a topic, and how many are in each public room and in its voice chat. Never who, and nothing about private ones. */
export async function GET(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response(null, { status: 403 });
  const no = refused(request);
  if (no) return no;
  const now = Date.now();
  const made = await topics();
  const count = (how: (id: string, now: number) => number) => Object.fromEntries([...rooms, ...made].map(({ id }) => [id, how(id, now)]));
  return Response.json({ topics: made, here: count(playing.count), voice: count(playing.voices) } satisfies OpenRooms, { headers: { "Cache-Control": "no-store" } });
}
