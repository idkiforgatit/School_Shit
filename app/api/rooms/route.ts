import { RoomServiceClient } from "livekit-server-sdk";
import { areas, channel, rooms, voiceCounts } from "@/components/campus/rooms";
import { rooms as playing } from "../friends/rooms";

// Only look up public channels. Never expose invite IDs or participant details.
const names = rooms.flatMap(({ id }) => areas.map((area) => channel(id, area)));

async function inVoice() {
  const { LIVEKIT_URL: url, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret } = process.env;
  if (!url || !key || !secret) return null;
  try {
    return voiceCounts(await new RoomServiceClient(url.replace(/^ws/, "http"), key, secret).listRooms(names));
  } catch {
    return null;
  }
}

/** How many are in each public room, and how many of them talk: null without a voice server. */
export async function GET(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response(null, { status: 403 });
  const here = Object.fromEntries(rooms.map(({ id }) => [id, playing.count(id, Date.now())]));
  return Response.json({ here, voice: await inVoice() }, { headers: { "Cache-Control": "no-store" } });
}
