import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error Node needs the .ts extension, which tsconfig doesn't allow in imports
import { ASK, type Calls, HAMSTER, hear, isOn, isOpen, MICHAEL, MOST, numberOf } from "./calls.ts";
import type { Kind, Said } from "./meet";

const say = (...words: Partial<Said>[]) => words.reduce<Calls>((calls, word, i) => hear(calls, { seq: i + 1, by: 1, at: i * 100, ...word } as Said), {});

test("a call for a pile fills up, and who it is for says where", () => {
  const call = say({ kind: "pile", n: [2] }, { kind: "in", of: 1, by: 3 }, { kind: "in", of: 1, by: 2 }, { kind: "in", of: 1, by: 3 }, { kind: "no", of: 1, by: 4 }, { kind: "in", of: 1, by: 4 }).pile!;
  assert.deepEqual([call.by, call.on, call.joined, call.not], [1, 2, [1, 3, 4], []]);
  const spot = { kind: "spot", of: 1, n: [5, -6, 1] } satisfies Partial<Said>;
  assert.equal(say({ kind: "pile", n: [2] }, { ...spot, by: 3 }).pile!.begun, undefined, "not for others to say");
  assert.deepEqual(say({ kind: "pile", n: [2] }, { ...spot, by: 2 }).pile!.begun, { at: 100, x: 5, z: -6, out: true });
  assert.ok(say({ kind: "pile", n: [-2] }, spot).pile!.begun, "the caller says it for the computer's friends");
});

test("Michael can be jumped on, and whoever plays the friends that called it says where", () => {
  assert.equal(numberOf(HAMSTER, 1), MICHAEL);
  const spot = { kind: "spot", of: 1, n: [5, -6, 1] } satisfies Partial<Said>; // he never gets away
  assert.deepEqual(say({ kind: "pile", n: [HAMSTER] }, { kind: "in", of: 1, by: 2 }, spot).pile!.begun, { at: 200, x: 5, z: -6, out: false });
  const bored = say({ kind: "pile", n: [HAMSTER, -2] }, { kind: "in", of: 1 }, spot).pile!;
  assert.deepEqual([bored.by, bored.joined, Boolean(bored.begun)], [-2, [-2, 1], true]);
});

test("no from who it is for ends it, and only one runs at a time", () => {
  const off = say({ kind: "pile", n: [2] }, { kind: "no", of: 1, by: 2 }).pile!;
  assert.ok(off.off && !isOpen(off, 200) && !isOn(off, 200));
  assert.equal(say({ kind: "pile", n: [2] }, { kind: "pile", n: [3], by: 4 }).pile!.on, 2);
  assert.equal(say({ kind: "pile", n: [2] }, { kind: "pile", n: [3], by: 4, at: ASK.pile + 5000 }).pile!.on, 3, "a forgotten one doesn't block");
  assert.equal(say({ kind: "pile", n: [2] }, { kind: "in", of: 1, by: 3, at: ASK.pile + 5000 }).pile!.joined.length, 1, "too late");
});

test("who leaves the room is out of every call, and takes along what only they can begin", () => {
  const [pile, gone] = [{ kind: "pile", n: [2] }, (by: number) => ({ kind: "gone", by })] as [Partial<Said>, (by: number) => Partial<Said>];
  const on = say(pile, { kind: "in", of: 1, by: 3 }, gone(1)).pile!;
  assert.deepEqual([on.off, on.joined], [false, [3]], "the others still jump");
  assert.ok(say(pile, { kind: "in", of: 1, by: 3 }, gone(2)).pile!.off, "nobody left to jump on");
  assert.ok(say(pile, gone(1)).pile!.off, "nobody left to jump");
  assert.ok(say({ kind: "pile", n: [-2] }, { kind: "in", of: 1, by: 3 }, gone(1)).pile!.off, "nobody to say where");
  for (const kind of ["race", "boss"] as const) {
    assert.ok(say({ kind }, { kind: "in", of: 1, by: 2 }, gone(1))[kind]!.off);
    assert.deepEqual(say({ kind }, { kind: "in", of: 1, by: 2 }, gone(2))[kind]!.joined, [1]);
  }
  const begun = say(pile, { kind: "spot", of: 1, by: 2, n: [0, 0, 0] });
  assert.equal(hear(begun, { kind: "gone", by: 1, seq: 9, at: 300 }), begun, "too late to stop it");
});

test("when more want to come than fit, the first ones do", () => {
  const all = (kind: Kind) => say({ kind, n: [30] }, ...Array.from({ length: 24 }, (_, i) => ({ kind: "in", of: 1, by: i + 2 }) satisfies Partial<Said>));
  assert.deepEqual([all("race").race!.joined, all("pile").pile!.joined.length, all("boss").boss!.joined.length], [[1, 2, 3, 4], MOST.pile, MOST.boss]);
});

test("nonsense starts nothing", () => {
  for (const n of [[], [-7], [1.5], [2, -9], [2, 3]]) assert.equal(say({ kind: "pile", n }).pile, undefined, String(n));
});

test("a race starts when who called it says so, and stands beside a pile", () => {
  const { race, pile } = say({ kind: "race", n: [77, 1], text: "[]" }, { kind: "pile", n: [1], by: 2 }, { kind: "in", of: 1, by: 2 }, { kind: "go", of: 1, by: 2 }, { kind: "go", of: 1 });
  assert.deepEqual([race!.seed, race!.up, race!.joined, race!.begun?.at], [77, true, [1, 2], 400]);
  assert.equal(pile!.on, 1);
});

test("a game for two takes two, starts without waiting, and comes to nothing when nobody comes", () => {
  const call = { kind: "planes", text: "q" } as const;
  assert.deepEqual(say(call, { kind: "in", of: 1, by: 2 }, { kind: "in", of: 1, by: 3 }).planes!.joined, [1, 2], "the first one who comes plays");
  assert.ok(say(call, { kind: "in", of: 1, by: 2 }, { kind: "go", of: 1 }).planes!.begun);
  const alone = say(call, { kind: "go", of: 1 }).planes!;
  assert.ok(alone.off && !alone.begun);
});
