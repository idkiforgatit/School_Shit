import { RoomServiceClient } from "livekit-server-sdk";
import { areas, channel, rooms, voiceCounts } from "@/components/campus/rooms";

// Only look up public channels. Never expose invite IDs or participant details.
const names = rooms.flatMap(({ id }) => areas.map((area) => channel(id, area)));

export async function GET(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response(null, { status: 403 });
  const { LIVEKIT_URL: url, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret } = process.env;
  if (!url || !key || !secret) return new Response(null, { status: 503 });
  try {
    const client = new RoomServiceClient(url.replace(/^ws/, "http"), key, secret);
    return Response.json(voiceCounts(await client.listRooms(names)), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
