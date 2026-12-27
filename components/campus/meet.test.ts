import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import type { Reply } from "./meet";
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) }); // the app leaves out the ".ts" that Node needs
const { cleanName, createRooms, FULL } = await import("./meet.ts" as string);

const rooms = () => createRooms((v: unknown) => (v === "red" ? "red" : "blue"));
const profile = (name: string) => ({ name, look: "red", shy: false });
const hello = (key: string, more = {}) => ({ key, state: [1, 2], seen: 0, version: 0, ...more });

test("friends in one room see each other, and nobody else does", () => {
  const [all, room, a, b, c] = [rooms(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const first = all.hello(room, hello(a, { profile: profile("Maya") }), 1000) as Reply<string>;
  assert.deepEqual([first.guests, first.states], [[], []]);
  all.hello(randomUUID(), hello(c, { profile: profile("Else") }), 1000);
  const second = all.hello(room, hello(b, { profile: { ...profile(" Leo\n\u202e"), look: "<script>" } }), 1100) as Reply<string>;
  assert.deepEqual(second.guests, [{ id: first.you, name: "Maya", look: "red", shy: false, group: 0 }]);
  assert.deepEqual(second.states, [[first.you, 100, [1, 2]]], "100 ms ago");
  assert.ok(!JSON.stringify(second).includes(a), "keys stay secret");
  const again = all.hello(room, hello(a, { version: first.version }), 1200) as Reply<string>;
  assert.deepEqual(again.guests?.[0], { id: second.you, name: "Leo", look: "blue", shy: false, group: 0 });
  assert.equal((all.hello(room, hello(a, { version: again.version }), 1300) as Reply<string>).guests, undefined, "only when it changed");
});

test("24 fit, and you only hear who is new, who changed and who left", () => {
  const [all, room] = [rooms(), randomUUID()];
  const keys = Array.from({ length: 24 }, () => randomUUID());
  const ids = keys.map((key, i) => (all.hello(room, hello(key, { profile: profile(`P${i}`) }), 1000 + i) as Reply<string>).you);
  assert.equal(new Set(ids).size, 24);
  assert.deepEqual([all.count(room, 1100), all.count(room, 60_000), all.count(randomUUID(), 1100)], [24, 0, 0], "the lobby counts who is still there");
  const me = (version: number, seen: number, now: number) => all.hello(room, hello(keys[0], { version, seen }), now) as Reply<string>;
  const full = me(0, 0, 1100);
  assert.deepEqual([full.guests?.length, full.states.length], [23, 23]);
  assert.ok(JSON.stringify(me(full.version, full.seq, 1110)).length < 24 * 40, "small when nothing changes");
  all.hello(room, hello(keys[4], { profile: profile("P4") }), 1120);
  assert.equal(me(full.version, full.seq, 1130).guests, undefined, "saying the same again is no news");
  all.hello(room, hello(keys[5], { profile: { ...profile("P5"), look: "blue" } }), 1140);
  const changed = me(full.version, full.seq, 1150);
  assert.deepEqual(changed.guests, [{ id: ids[5], name: "P5", look: "blue", shy: false, group: 0 }]);
  all.leave(room, keys[7]);
  const left = me(changed.version, changed.seq, 1160);
  assert.deepEqual([left.guests, left.states.length, left.said.map((s) => [s.kind, s.by])], [[], 22, [["gone", ids[7]]]]);
  const next = all.hello(room, hello(randomUUID(), { profile: profile("New") }), 1170) as Reply<string>;
  assert.equal(next.you, ids[7], "their number is free again");
  assert.equal(all.hello(room, hello(randomUUID(), { profile: profile("X") }), 1180), 429);
  assert.equal(all.hello(room, hello(keys[1], { words: [{ kind: "gone" }] }), 1190), 400, "only the server says that");
});

test("a state is from when it was sent, unless that can't be", () => {
  const [all, room, a, b] = [rooms(), randomUUID(), randomUUID(), randomUUID()];
  all.hello(room, hello(b, { profile: profile("B") }), 5000);
  for (const [at, ago] of [[4960, 50], [undefined, 10], [9999, 10], [-5, 10], ["x", 10]]) {
    all.hello(room, hello(a, { at, profile: profile("A") }), 5000);
    assert.equal((all.hello(room, hello(b), 5010) as Reply<string>).states[0][1], ago, String(at));
  }
});

test("a word reaches everybody once, in order", () => {
  const [all, room, a, b] = [rooms(), randomUUID(), randomUUID(), randomUUID()];
  const { seq } = all.hello(room, hello(a, { profile: profile("A") }), 1000) as Reply<string>;
  const { you } = all.hello(room, hello(b, { profile: profile("B"), words: [{ kind: "pile", n: [1] }, { kind: "in", of: 1 }] }), 1010) as Reply<string>;
  const heard = all.hello(room, hello(a, { seen: seq }), 1020) as Reply<string>;
  assert.deepEqual(heard.said.map((s) => [s.kind, s.by, s.seq]), [["pile", you, seq + 1], ["in", you, seq + 2]]);
  assert.equal((all.hello(room, hello(a, { seen: heard.seq }), 1030) as Reply<string>).said.length, 0);
});

test("a room that starts again is news to everybody", () => {
  const [room, a, b] = [randomUUID(), randomUUID(), randomUUID()];
  const meet = (all: ReturnType<typeof rooms>, now: number, keys: string[]) => keys.map((key) => all.hello(room, hello(key, { profile: profile("X") }), now) as Reply<string>);
  const [, last] = meet(rooms(), 1000, [a, b]);
  const all = rooms(); // the server restarted, and they come back the other way round
  const [, again] = meet(all, 60_000, [b, a]);
  assert.ok(again.version > last.version && again.seq > last.seq);
  assert.equal((all.hello(room, hello(a, { version: last.version, seen: last.seq }), 60_100) as Reply<string>).guests?.length, 1);
  assert.equal(typeof all.hello(room, hello(a, { state: [Date.now()] }), 60_200), "object", "the number of a race fits");
  // Who still knows the whiteboard of before hears that it is another one, also when somebody has drawn on it already
  const board = (of: ReturnType<typeof rooms>, key: string, now: number, more: object) => (of.hello(room, hello(key, { profile: profile("X"), ...more }), now) as Reply<string>).board;
  const old = rooms();
  const pen = { id: "one", kind: "pen", ink: "#26303d", size: 1, points: [0, 0, 9, 9] };
  const before = board(old, a, 1000, { board: 0, draw: { put: [pen] } })!;
  assert.equal(board(old, a, 1100, { board: before.v }), undefined, "nothing new");
  const next = board(all, a, 60_300, { board: before.v })!;
  assert.ok(next.all && next.all !== before.all);
  board(all, b, 60_400, { draw: { put: [pen] } });
  assert.deepEqual([board(all, a, 60_500, { board: before.v })!.all, board(all, a, 60_600, { board: next.v })!.all], [next.all, undefined]);
});

test("one address can't take every place and every room, and a class at school fits", () => {
  const all = rooms();
  const come = (room: string, who?: string, key = randomUUID(), now = 1000) => typeof all.hello(room, hello(key, { profile: profile("X") }), now, who);
  const [open, mine] = [Array.from({ length: 4 }, () => randomUUID()), randomUUID()];
  assert.equal(come(open[0], "school", mine), "object");
  for (let i = 0; i < 39; i++) assert.equal(come(open[i % 2], "school"), "object", `${i} from one school`);
  for (let i = 0; i < 200; i++) come(randomUUID(), "one script");
  assert.ok(all.size < 40, String(all.size));
  assert.equal(come(open[2], "one script"), "number");
  assert.equal(come(open[2], "somebody else"), "object");
  assert.equal(come(open[0], "school", mine), "object", "who is in stays in");
  assert.equal(come(open[3], "one script", undefined, 60_000), "object", "it counts who is there now");
});

test("who is gone leaves, a full room is full, and nonsense is refused", () => {
  const [all, room] = [rooms(), randomUUID()];
  const keys = Array.from({ length: FULL + 1 }, () => randomUUID());
  const last = keys.map((key) => all.hello(room, hello(key, { profile: profile("X") }), 0)).at(-1);
  assert.equal(last, 429);
  all.leave(room, keys[0]);
  assert.equal(typeof all.hello(room, hello(keys[FULL], { profile: profile("X") }), 5), "object");
  assert.equal(all.hello(room, hello(keys[1]), 20_000), 409, "asleep: introduce yourself again");
  assert.equal((all.hello(room, hello(keys[1], { profile: profile("X") }), 20_000) as Reply<string>).guests?.length, 0);
  const bad = [null, {}, hello("me"), hello(keys[1], { state: [Infinity] }), hello(keys[1], { state: Array(99).fill(0) }), hello(keys[1], { words: [{ kind: "eval" }] }), hello(keys[1], { words: [{ kind: "in", text: "hi" }] }), hello(keys[1], { seen: -1 })];
  for (const from of bad) assert.equal(all.hello(room, from, 20_010), 400, JSON.stringify(from));
  assert.equal(all.hello("lobby", hello(keys[1]), 20_010), 400);
  all.hello(randomUUID(), hello(randomUUID(), { profile: profile("X") }), 90_000);
  assert.equal(all.size, 1, "empty rooms go");
  assert.equal(cleanName("  \u200b\n "), "");
});

test("the link of a room opens it, and anything else doesn't", async () => {
  const { inviteFromHash, rooms: open } = await import("./rooms.ts" as string);
  assert.equal(inviteFromHash(`#voice=${open[0].id}`), open[0].id);
  assert.equal(inviteFromHash("#voice=../../secret"), null);
  assert.equal(inviteFromHash(""), null);
});
