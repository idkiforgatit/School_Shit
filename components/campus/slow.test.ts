import assert from "node:assert/strict";
import { test } from "node:test";
const { createJudge } = await import("./slow.ts" as string);

/** Plays for a while: `took` says how long a picture takes at a time in seconds, drawn whole or simple. */
function play(seconds: number, took: (t: number, simple: boolean, i: number) => number | undefined) {
  const seen = { simple: false, changes: [] as number[], kept: false };
  let t = 0;
  const judge = createJudge((on: boolean) => {
    seen.simple = on;
    seen.changes.push(Math.round(t));
  }, () => void (seen.kept = true));
  for (let i = 0; t < seconds; i++) {
    const ms = took(t, seen.simple, i);
    judge(ms);
    t += (ms ?? 600) / 1000;
  }
  return seen;
}

test("a slow computer gets a simpler picture, and keeps it for the next visits", () => {
  const slow = play(300, (_, simple) => (simple ? 21 : 31));
  assert.ok(slow.simple && slow.kept && slow.changes[0] <= 12, String(slow.changes));
  const quick = play(300, (_, simple) => (simple ? 12 : 31)); // so quick then that it tries the whole picture once more
  assert.ok(quick.simple && quick.kept && quick.changes.length === 3, String(quick.changes));
});

test("loading, hitches and another program don't take anything away", () => {
  assert.deepEqual(play(300, (t) => (t < 7 ? 45 : 17)).changes, [], "a slow start");
  assert.deepEqual(play(300, (_, __, i) => (i % 40 === 0 ? 180 : i % 5 === 0 ? 40 : 17)).changes, [], "hitches");
  assert.deepEqual(play(300, (t, _, i) => (i % 9 === 0 ? undefined : t % 20 < 9 ? 60 : 17)).changes, [], "it loads now and then");
  const busy = play(300, (t, simple) => (t > 30 && t < 60 ? (simple ? 30 : 45) : 17));
  assert.ok(!busy.simple && !busy.kept, "another program for half a minute");
  const twice = play(1000, (t, simple) => (t % 400 > 30 && t % 400 < 60 ? (simple ? 30 : 45) : 17));
  assert.ok(!twice.simple && !twice.kept, "and again later");
});

test("a screen or a battery that allows no more than 30 pictures a second keeps the whole one", () => {
  const { simple, kept, changes } = play(300, () => 33.3);
  assert.ok(!simple && !kept && changes.length === 2, String(changes));
});
