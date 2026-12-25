import assert from "node:assert/strict";
// @ts-expect-error Node has it, its types here are older
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { Hands, News, Plane } from "./duel";

// The app leaves out the ".ts" that Node needs
type Next = (name: string, context: object) => object;
registerHooks({ resolve: (name: string, context: object, next: Next) => next(/^\.\/[\w-]+$/.test(name) ? `${name}.ts` : name, context) });
const { aimAt, createDuel, HITS, MIDDLE } = await import("./duel");

const question = { id: "q", ask: "x + 1 = 3", why: "3 − 1 = 2", options: [{ text: "4", hint: "no" }, { text: "2" }, { text: "3", hint: "no" }] };
const town = (x: number, z: number) => (Math.abs(x) < 8 && Math.abs(z) < 8 ? 12 : 3);
const start = { x: 12, y: 4, z: -12 };
const idle: Hands = { turn: 0, climb: 0, fire: false };
// The same luck every time
let seed = 7;
Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const aim = (p: Plane, to: { x: number; y: number; z: number }): Hands => ({
  turn: Math.max(-1, Math.min(1, -wrap(Math.atan2(p.x - to.x, p.z - to.z) - p.yaw) * 2.4)),
  climb: Math.max(-1, Math.min(1, Math.atan2(to.y - p.y, Math.hypot(to.x - p.x, to.z - p.z)) * 1.5)),
  fire: false,
});

/** Plays a whole fight. `knows` is how often the pilot is right, `slowly` how long they think. Gives who won and how long it took. */
function play(skill: number, knows: number, slowly: number) {
  const duel = createDuel(() => question, skill, town, start);
  const counts = { asks: 0, pops: 0, wrongs: 0 };
  let since = 0;
  let goal: number | undefined;
  for (let t = 0; t < 600; t += 1 / 60) {
    const [you, other] = duel.planes;
    since += 1 / 60;
    if (duel.balloons.length && goal === undefined && since > slowly) goal = Math.random() < knows ? 1 : 0;
    const open = goal !== undefined && duel.balloons[goal] && !duel.balloons[goal].gone ? duel.balloons[goal] : duel.balloons.find((b) => !b.gone && !b.hint);
    const target = you.balls ? other : goal === undefined || !open ? { ...MIDDLE, y: 20 } : open;
    const news: News[] = duel.tick(1 / 60, { ...aim(you, target), fire: Boolean(you.balls && aimAt(you, other)) });
    for (const n of news) {
      if (n.kind === "ask") [since, goal, counts.asks] = [0, undefined, counts.asks + 1];
      if (n.kind === "pop") counts[n.hint ? "wrongs" : "pops"]++;
    }
    for (const p of duel.planes) {
      assert.ok(Number.isFinite(p.x + p.y + p.z + p.yaw), "it stays a number");
      assert.ok(Math.hypot(p.x - MIDDLE.x, p.z - MIDDLE.z) < 76 && p.y < 48 && p.y > 2, `in the arena: ${p.x}, ${p.y}, ${p.z}`);
      assert.ok(p.y > town(p.x, p.z), `in a building: ${p.x}, ${p.y}, ${p.z}`);
    }
    if (duel.over) return { won: duel.planes[0].hits === HITS, t, ...counts };
  }
  return { won: false, t: 600, ...counts };
}
const many = (skill: number, knows: number, slowly: number, games = 60) => {
  const all = Array.from({ length: games }, () => play(skill, knows, slowly));
  const mean = (key: "t" | "asks" | "wrongs") => all.reduce((sum, g) => sum + g[key], 0) / games;
  return { wins: all.filter((g) => g.won).length / games, seconds: mean("t"), asks: mean("asks") };
};

test("knowing the answers wins, guessing loses, however fast", () => {
  const [sure, guess, fast] = [many(0.35, 0.95, 3.5), many(0.35, 0.33, 3.5), many(0.35, 0.33, 1)];
  assert.ok(sure.wins > 0.8 && guess.wins < 0.35 && fast.wins < 0.35, `${sure.wins} against ${guess.wins} and ${fast.wins}`);
});

test("a fight is a few minutes at most and asks enough", () => {
  const { seconds, asks } = many(0.35, 0.8, 4.5);
  assert.ok(seconds > 30 && seconds < 240, `${seconds} s`);
  assert.ok(asks >= 4, `${asks} questions`);
});

test("a better rival is harder to beat", () => assert.ok(many(0, 0.8, 5).wins > many(1, 0.8, 5).wins));

test("a wrong answer slows time down, gives the other one a paper ball, and only the first try counts", () => {
  const duel = createDuel(() => question, 0, town, start);
  while (!duel.balloons.length) duel.tick(1 / 60, idle);
  Object.assign(duel.planes[0], { x: duel.balloons[0].x, y: duel.balloons[0].y, z: duel.balloons[0].z });
  const [pop] = duel.tick(1 / 60, idle);
  assert.ok(pop.kind === "pop" && pop.hint === "no" && duel.slow);
  assert.deepEqual(duel.planes.map((p: Plane) => p.balls), [0, 1]);
  Object.assign(duel.planes[0], { x: duel.balloons[1].x, y: duel.balloons[1].y, z: duel.balloons[1].z });
  duel.tick(1 / 60, idle);
  assert.deepEqual(duel.planes.map((p: Plane) => p.balls), [0, 1]);
});

test("nobody flies through a building, however low and straight they go for it", () => {
  const duel = createDuel(() => question, 1, town, start);
  const [you] = duel.planes;
  for (let i = 0; i < 60 * 240; i++) {
    const turn = i % 500; // every few seconds they go for another corner of it
    const goal = { x: Math.sin(Math.floor(i / 500)) * 8, y: 0, z: Math.cos(Math.floor(i / 500)) * 8 };
    if (!turn) Object.assign(you, { x: goal.x * -3.5, z: goal.z * -3.5, y: 4.1, yaw: Math.atan2(goal.x * -4.5, goal.z * -4.5) + Math.sin(i), pitch: -0.3 }); // from close by, and low
    duel.tick(1 / 60, aim(you, goal));
    assert.ok(you.y > town(you.x, you.z), `${i}: ${you.x}, ${you.y}, ${you.z}`);
  }
});
