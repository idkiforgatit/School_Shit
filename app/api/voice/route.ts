import { randomUUID } from "node:crypto";
import { AccessToken, TrackSource } from "livekit-server-sdk";
// @ts-expect-error Node runs the route tests directly with TypeScript extensions.
import { areas, channel, roomId } from "../../../components/campus/rooms.ts";

const allowedAreas = new Set<string>(areas);

// Each shared room or private invite grants access to one group. Never sign client-supplied
// identities or grants. Replace link access with membership checks if accounts are added.
export async function POST(request: Request) {
  const url = process.env.LIVEKIT_URL;
  const key = process.env.LIVEKIT_API_KEY;
  const secret = process.env.LIVEKIT_API_SECRET;
  if (!url || !key || !secret) return new Response(null, { status: 503 });

  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response(null, { status: 403 });
  const id = request.headers.get("x-study-room");
  const area = request.headers.get("x-study-area");
  if (!id || !roomId.test(id) || !area || !allowedAreas.has(area)) return new Response(null, { status: 400 });

  const identity = randomUUID();
  const token = new AccessToken(key, secret, {
    identity,
    name: "Student " + identity.slice(0, 4),
    ttl: "5m",
  });
  token.addGrant({
    room: channel(id, area),
    roomJoin: true,
    canSubscribe: true,
    canPublish: true,
    canPublishSources: [TrackSource.MICROPHONE],
    canPublishData: false,
  });
  return Response.json({ url, token: await token.toJwt() }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
