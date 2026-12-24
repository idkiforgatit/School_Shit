import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { test } from "node:test";
import { POST } from "./route.ts";
import { areas, channel, inviteFromHash, rooms, voiceCounts } from "../../../components/campus/rooms.ts";

test("lobby links open the matching group and only public voice counts are listed", () => {
  const [first, second, third] = rooms;
  const privateId = randomUUID();
  for (const id of [...rooms.map((room) => room.id), privateId]) {
    assert.equal(inviteFromHash("#voice=" + id), id);
  }
  assert.equal(inviteFromHash("#voice=unknown"), null);
  assert.equal(inviteFromHash(""), null);
  assert.equal(new Set(rooms.flatMap(({ id }) => areas.map((area) => channel(id, area)))).size, rooms.length * areas.length);
  assert.deepEqual(voiceCounts([
    { name: channel(first.id, "lounge"), numParticipants: 2 },
    { name: channel(first.id, "class"), numParticipants: 3 },
    { name: channel(second.id, "yard"), numParticipants: 1 },
    { name: channel(privateId, "yard"), numParticipants: 9 },
  ]), { [first.id]: 5, [second.id]: 1, [third.id]: 0 });
});

const id = randomUUID();
const request = (room, area = "yard", site = "same-origin") => POST(new Request("http://localhost/api/voice", {
  method: "POST", headers: { "x-study-room": room, "sec-fetch-site": site, ...(area && { "x-study-area": area }) },
}));

test("voice grants are scoped to one invite, one campus area and the microphone", async () => {
  delete process.env.LIVEKIT_API_SECRET;
  assert.equal((await request(id)).status, 503);
  process.env.LIVEKIT_URL = "ws://127.0.0.1:7880";
  process.env.LIVEKIT_API_KEY = randomUUID();
  process.env.LIVEKIT_API_SECRET = randomBytes(32).toString("hex");
  assert.equal((await request("public")).status, 400);
  assert.equal((await request(id, null)).status, 400);
  assert.equal((await request(id, "lounge-class")).status, 400);
  assert.equal((await request(id, "yard", "cross-site")).status, 403);

  async function join(room = id, area = "yard") {
    const response = await request(room, area);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /no-store/);
    const data = await response.json();
    assert.deepEqual(Object.keys(data).sort(), ["token", "url"]);
    return JSON.parse(Buffer.from(data.token.split(".")[1], "base64url").toString());
  }
  const first = await join();
  const friend = await join();
  assert.notEqual(first.sub, friend.sub);
  assert.equal(first.video.room, friend.video.room);
  assert.notEqual(first.video.room, (await join(randomUUID())).video.room);
  for (const area of ["yard", "hall", "lounge", "class", "basement"]) {
    assert.equal((await join(id, area)).video.room, `study-${id}-${area}`);
  }
  assert.equal(first.video.roomJoin, true);
  assert.equal(first.video.canPublishData, false);
  assert.deepEqual(first.video.canPublishSources, ["microphone"]);
  assert.ok(first.exp > Date.now() / 1000 && first.exp <= Date.now() / 1000 + 301);
});
