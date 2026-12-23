import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { test } from "node:test";
import { POST } from "./route.ts";

const id = randomUUID();
const request = (room, site = "same-origin") => POST(new Request("http://localhost/api/voice", {
  method: "POST", headers: { "x-study-room": room, "sec-fetch-site": site },
}));

test("voice access is scoped to the invite and microphone", async () => {
  delete process.env.LIVEKIT_API_SECRET;
  assert.equal((await request(id)).status, 503);
  process.env.LIVEKIT_URL = "ws://127.0.0.1:7880";
  process.env.LIVEKIT_API_KEY = randomUUID();
  process.env.LIVEKIT_API_SECRET = randomBytes(32).toString("hex");
  assert.equal((await request("public")).status, 400);
  assert.equal((await request(id, "cross-site")).status, 403);

  async function join() {
    const response = await request(id);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /no-store/);
    const data = await response.json();
    assert.deepEqual(Object.keys(data).sort(), ["token", "url"]);
    return JSON.parse(Buffer.from(data.token.split(".")[1], "base64url").toString());
  }
  const first = await join();
  assert.notEqual(first.sub, (await join()).sub);
  assert.equal(first.video.room, "study-" + id);
  assert.equal(first.video.roomJoin, true);
  assert.equal(first.video.canPublishData, false);
  assert.deepEqual(first.video.canPublishSources, ["microphone"]);
  assert.ok(first.exp > Date.now() / 1000 && first.exp <= Date.now() / 1000 + 301);
});
