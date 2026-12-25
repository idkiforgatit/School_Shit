import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { Friend } from "./friends";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { createFriends, pace } = await import("./friends");
const { createRooms } = await import("./meet");
const { OUTFITS } = await import("./people");

test("the more people, the less often each of them asks", () => {
  assert.ok(pace(1) > 1000);
  for (let n = 2; n <= 24; n++) assert.ok(pace(n) >= 90 && (n * 1000) / pace(n) <= 101, String(n));
});

test("you see somebody walk evenly, and never backwards", async () => {
  const [rooms, room, wait] = [createRooms((v) => v), randomUUID(), (ms: number) => new Promise((done) => setTimeout(done, ms))];
  globalThis.fetch = (async (_: string, { body }: { body: string }) => {
    await wait(20 + Math.random() * 30);
    const reply = rooms.hello(room, JSON.parse(body), Date.now());
    await wait(20 + Math.random() * 30);
    return { ok: typeof reply !== "number", status: reply, json: async () => JSON.parse(JSON.stringify(reply)) };
  }) as never;
  const join = (name: string, guests: (all: Friend[]) => void = () => {}) => createFriends(room, { name, look: OUTFITS[0], shy: false }, { guests, said() {}, line() {} });
  Object.defineProperty(globalThis, "navigator", { value: { sendBeacon: () => true }, configurable: true });
  let names = "";
  const [a, b] = [join("A", (all) => (names = all.map((g) => g.name).join())), join("B")];
  const start = performance.now();
  const seen: number[] = [];
  while (performance.now() < start + 3500) {
    Object.assign(b.mine, { x: (performance.now() - start) / 250, speed: 4, turn: Math.PI / 2, pose: "Run" }); // 4 m a second
    const x = a.guests[0] && a.see(a.guests[0].id)?.x;
    if (x && performance.now() > start + 1500) seen.push(x);
    await wait(10);
  }
  a.leave();
  b.leave();
  assert.equal(names, "B");
  assert.ok(seen.every((x, i) => !i || x > seen[i - 1] - 0.001), "never backwards");
  const speed = (seen.at(-1)! - seen[0]) / 2;
  assert.ok(speed > 3.4 && speed < 4.6, String(speed));
});
