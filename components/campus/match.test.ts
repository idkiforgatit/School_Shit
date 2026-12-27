import assert from "node:assert/strict";
// @ts-expect-error Node has it, its types here are older
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { Match } from "./match";
import type { Plane } from "./duel";

// The app leaves out the ".ts" that Node needs
type Next = (name: string, context: object) => object;
registerHooks({ resolve: (name: string, context: object, next: Next) => next(/^\.\/[\w-]+$/.test(name) ? `${name}.ts` : name, context) });
const { aimAt, createDuel, HITS, MIDDLE } = await import("./duel");
const { createHockey, POINTS } = await import("./hockey");
const { isAlone, raceOf } = await import("./match");

let seed = 11;
Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const questions = Array.from({ length: 20 }, (_, i) => ({ id: `q${i}`, ask: "x + 1 = 3", why: "3 − 1 = 2", options: [0, 1, 2].map((o) => (o === i % 3 ? { text: "2" } : { text: String(o + 5), hint: "no" })) }));
/** How high the roofs are: a building in the middle. */
const town = (x: number, z: number) => (Math.abs(x) < 8 && Math.abs(z) < 8 ? 12 : 3);
type Game = { more: number[]; hear: (by: number, at: number, n: number[]) => void };

/** Two screens and a server between them. Words and places take `slow` ms, sometimes much longer, and arrive in the same order for both. */
function net(slow: number) {
  let time = 1e12;
  const games: Game[] = [];
  const words: { by: number; n: number[]; at: number; to: number[] }[] = [];
  const places: { from: number; at: number; there: number; more: number[] }[] = [];
  const got: (typeof places[number] | undefined)[] = [];
  const late = () => slow * (0.5 + Math.random()) + (Math.random() < 0.03 ? slow * 3 : 0);
  const match = (side: 0 | 1): Match => ({
    id: 5, foe: 2 - side, side, start: time + 500, now: () => time,
    last: () => got[side] && { more: got[side].more, ago: (time - got[side].at) / 1000 },
    say(...n) {
      const at = time + late() / 2; // the server has it, and only then sends it on: so it is the same order for both
      words.push({ by: side, n, at, to: [0, 0].map(() => at + late() / 2) });
    },
  });
  const next = () => {
    let i = 0;
    return () => questions[i++ % questions.length];
  };
  return {
    match, next, games,
    get time() { return time; },
    /** `ms` later. */
    pass(ms: number) {
      time += ms;
      words.sort((a, b) => a.at - b.at);
      for (const side of [0, 1])
        for (const word of words) {
          if (word.to[side] === -1) continue;
          if (word.to[side] > time) break; // the later ones wait for it
          word.to[side] = -1;
          games[side].hear(word.by === side ? 0 : 1, word.at, word.n);
        }
      for (const from of [0, 1]) {
        const last = places.findLast((p) => p.from === from);
        if (!last || time - last.at > 70 + slow / 2) places.push({ from, at: time, there: time + late(), more: games[from].more.map((v) => Math.round(v * 100) / 100) });
        const there = places.findLast((p) => p.from === from && p.there <= time);
        if (there) got[1 - from] = there;
      }
      if (places.length > 60) places.splice(0, 20);
    },
  };
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
function steer(p: Plane, to: { x: number; y: number; z: number }) {
  const [off, flat] = [wrap(Math.atan2(p.x - to.x, p.z - to.z) - p.yaw), Math.hypot(to.x - p.x, to.z - p.z)];
  return {
    turn: flat < 13 && Math.abs(off) > 0.9 ? 0 : Math.max(-1, Math.min(1, -off * 2.4)), // too near to turn into it: on first, or it would go round and round
    climb: Math.max(-1, Math.min(1, Math.atan2(to.y - p.y, flat) * 1.5)),
  };
}

/** A whole plane fight. `knows` is how often each of them is right. */
function fight(slow: number, knows: [number, number]) {
  const wire = net(slow);
  const duels = ([0, 1] as const).map((side) => createDuel(wire.next(), town, { x: 12, y: 4.2, z: -12 }, wire.match(side)));
  wire.games.push(...duels);
  const goal: (number | undefined)[] = [];
  const off: number[] = [];
  const firsts = [0, 0];
  for (let t = 0; t < 600; t += 1 / 60) {
    wire.pass(1000 / 60);
    for (const [side, duel] of duels.entries()) {
      const [me, other] = duel.planes;
      const open = duel.balloons.findIndex((b) => !b.gone);
      if (!duel.balloons.length) goal[side] = undefined;
      else if (goal[side] === undefined || duel.balloons[goal[side]]?.gone !== false) {
        const right = duel.balloons.findIndex((b) => !b.hint);
        goal[side] = Math.random() < knows[side] ? right : open;
      }
      const at = me.balls ? other : (duel.balloons[goal[side] ?? 9] ?? { x: 4 + side * 9, y: 20, z: -12 });
      for (const n of duel.tick(1 / 60, { ...steer(me, at), fire: Boolean(me.balls && aimAt(me, other)) })) if (n.kind === "pop" && !n.by && !n.hint) firsts[side]++;
    }
    for (const { planes: [p] } of duels) {
      assert.ok(Math.hypot(p.x - MIDDLE.x, p.z - MIDDLE.z) < 76 && p.y < 48, `in the arena: ${p.x}, ${p.y}, ${p.z}`);
      assert.ok(p.y > town(p.x, p.z), `in a building: ${p.x}, ${p.y}, ${p.z}`);
    }
    const [a, b] = duels;
    if (t > 3 && !a.planes[0].dazed) off.push(Math.hypot(a.planes[0].x - b.planes[1].x, a.planes[0].y - b.planes[1].y, a.planes[0].z - b.planes[1].z));
    if (a.over && b.over) return { t, hits: duels.map((d) => d.planes.map((p) => p.hits)), firsts, off: off.sort((x, y) => x - y)[Math.floor(off.length * 0.95)] };
  }
  assert.fail("a fight has to end");
}

test("two who fight on two screens see the same end, also when the line is slow", () => {
  for (const slow of [40, 120, 300])
    for (let i = 0; i < 8; i++) {
      const { hits: [a, b], t, off } = fight(slow, [0.9, 0.9]);
      assert.deepEqual(a, b.toReversed(), `both count the same, at ${slow} ms`);
      assert.ok(Math.max(...a) === HITS && Math.min(...a) < HITS);
      assert.ok(t > 15 && t < 400, `${t} s`);
      if (slow < 200) assert.ok(off < 4, `your friend's plane is nearly where they are: ${off} m`);
      if (process.env.SHOW) console.log(slow, t.toFixed(0), "s", a.join(":"), `${off.toFixed(1)} m off`);
    }
});

test("knowing wins the fight, whoever called it", () => {
  const wins = [[0.95, 0.35], [0.35, 0.95]].map((knows, i) => Array.from({ length: 20 }, () => fight(90, knows as [number, number])).filter(({ hits: [a] }) => a[i] === HITS).length);
  if (process.env.SHOW) console.log("who knows more wins", wins.join(" and "), "of 20");
  assert.ok(wins.every((n) => n >= 14), wins.join());
});

/** A whole hockey match. */
function hockey(slow: number, knows: [number, number]) {
  const wire = net(slow);
  const tables = ([0, 1] as const).map((side) => createHockey(wire.next(), wire.match(side)));
  wire.games.push(...tables);
  const think = [0, 0];
  const off = [0, 0];
  let [asks, jumps] = [0, 0];
  const before = [{ x: 0, z: 0 }, { x: 0, z: 0 }];
  for (let t = 0; t < 900; t += 1 / 60) {
    wire.pass(1000 / 60);
    for (const [side, table] of tables.entries()) {
      const { puck, mallets: [m] } = table;
      if (Math.random() < 1 / 40) off[side] = (Math.random() - 0.5) * 0.2;
      const mine = puck.z > 0.02 && puck.z < m.z;
      const to = mine && Math.hypot(puck.vx, puck.vz) < 1.6 ? { x: puck.x + off[side], z: puck.z } : { x: Math.max(-0.2, Math.min(0.2, puck.x + off[side])), z: 0.85 };
      const far = Math.hypot(to.x - m.x, to.z - m.z);
      const k = Math.min(1, 1.6 / 60 / Math.max(0.001, far));
      let still = false;
      for (const n of table.tick(1 / 60, { x: m.x + (to.x - m.x) * k, z: m.z + (to.z - m.z) * k })) {
        if (n.kind === "goal" || n.kind === "settled" || n.kind === "serve") still = true;
        if (n.kind !== "goal") continue;
        think[side] = 2 + Math.random() * 3;
        if (!side) asks++;
      }
      if (table.asking && (think[side] -= 1 / 60) < 0) table.answer(table.asking.question.options.findIndex((o) => (o.hint === undefined) === Math.random() < knows[side]));
      assert.ok(Number.isFinite(puck.x + puck.z) && Math.abs(puck.x) < 0.56 && Math.abs(puck.z) < 1.4, `the puck stays on the table: ${puck.x}, ${puck.z}`);
      const { x, z } = table.seen;
      const jump = Math.hypot(x - before[side].x, z - before[side].z);
      if (!still && jump > 0.3) jumps++;
      before[side] = { x, z };
    }
    const [a, b] = tables;
    if (a.over && b.over) return { t, asks, jumps, scores: tables.map((x) => [...x.score]) };
  }
  assert.fail(`a match has to end: ${tables.map((x) => x.score.join(":"))}, ${asks} goals`);
}

test("two at one hockey table on two screens count the same, and the puck doesn't jump about", () => {
  for (const slow of [40, 120, 300]) {
    let jumped = 0;
    for (let i = 0; i < 8; i++) {
      const { scores: [a, b], t, asks, jumps } = hockey(slow, [0.8, 0.8]);
      assert.deepEqual(a, b.toReversed(), `both count the same, at ${slow} ms`);
      assert.equal(Math.max(...a), POINTS);
      assert.ok(t < 600 && asks >= POINTS, `${t} s, ${asks} questions`);
      jumped += jumps;
      if (process.env.SHOW) console.log(slow, t.toFixed(0), "s", a.join(":"), asks, "questions", jumps, "jumps");
    }
    if (slow < 200) assert.ok(jumped < 12, `it jumped ${jumped} times in 8 matches`);
  }
});

test("knowing wins at the table too, whoever called it", () => {
  const wins = [[0.95, 0.35], [0.35, 0.95]].map((knows, i) => Array.from({ length: 16 }, () => hockey(90, knows as [number, number])).filter(({ scores: [a] }) => a[i] === POINTS).length);
  if (process.env.SHOW) console.log("who knows more wins", wins.join(" and "), "of 16");
  assert.ok(wins.every((n) => n >= 12), wins.join());
});

test("who leaves ends it for the other one", () => {
  const wire = net(50);
  for (const game of [createDuel(wire.next(), town, { x: 12, y: 4, z: -12 }, wire.match(0)), createHockey(wire.next(), wire.match(0))]) {
    game.quit();
    game.quit();
    assert.ok(game.over);
    assert.deepEqual(game.tick(1 / 60, { x: 0, z: 0, turn: 0, climb: 0, fire: false }), [{ kind: "left" }]);
  }
});

test("a game never goes on alone: not when the other one missed the start, nor when it is over for them", () => {
  let time = 1000;
  const match = { id: 5, start: 2000, now: () => time };
  assert.ok(!isAlone(match, undefined) && !isAlone(match, 0), "they are still getting there");
  time = 9000;
  assert.ok(!isAlone(match, raceOf(5, false)));
  for (const race of [raceOf(5, true), undefined, 0, 6]) assert.ok(isAlone(match, race), String(race));
});

/** For one screen alone: what you say you hear at once, and nothing of your friend. */
const alone = (game: () => Pick<Game, "hear">): Match => ({ id: 5, foe: 2, side: 0, start: 0, now: () => 1e12, last: () => undefined, say: (...n) => game().hear(0, 1e12, n) });

test("a wrong balloon gives the other one a paper ball, and only the first try counts", () => {
  const duel: ReturnType<typeof createDuel> = createDuel(() => questions[1], town, { x: 12, y: 4, z: -12 }, alone(() => duel));
  const idle = { turn: 0, climb: 0, fire: false };
  const [you] = duel.planes;
  const to = (i: number) => Object.assign(you, { x: duel.balloons[i].x, y: duel.balloons[i].y, z: duel.balloons[i].z, dazed: 0 });
  while (!duel.balloons.length) duel.tick(1 / 60, idle);
  to(0);
  duel.tick(1 / 60, idle);
  assert.deepEqual(duel.tick(1 / 60, idle).map((n) => n.kind === "pop" && [n.by, n.hint]), [[0, "no"]]);
  assert.deepEqual(duel.planes.map((p: Plane) => p.balls), [0, 1]);
  to(1);
  duel.tick(1 / 60, idle);
  assert.equal(duel.balloons.length, 0, "the right one ends the question");
  assert.deepEqual(duel.planes.map((p: Plane) => p.balls), [0, 1]);
});

test("nobody flies through a building, however low and straight they go for it", () => {
  const duel: ReturnType<typeof createDuel> = createDuel(() => questions[1], town, { x: 12, y: 4, z: -12 }, alone(() => duel));
  const [you] = duel.planes;
  for (let i = 0; i < 60 * 240; i++) {
    const turn = i % 500; // every few seconds they go for another corner of it
    const goal = { x: Math.sin(Math.floor(i / 500)) * 8, y: 0, z: Math.cos(Math.floor(i / 500)) * 8 };
    if (!turn) Object.assign(you, { x: goal.x * -3.5, z: goal.z * -3.5, y: 4.1, yaw: Math.atan2(goal.x * -4.5, goal.z * -4.5) + Math.sin(i), pitch: -0.3 }); // from close by, and low
    duel.tick(1 / 60, { ...steer(you, goal), fire: false });
    assert.ok(you.y > town(you.x, you.z), `${i}: ${you.x}, ${you.y}, ${you.z}`);
  }
});

test("a quick hand doesn't jump over the puck, also on a slow phone", () => {
  let through = 0;
  for (let i = 0; i < 40; i++) {
    const game: ReturnType<typeof createHockey> = createHockey(() => questions[1], alone(() => game));
    const at = { x: 0, z: 0.35 + i / 200 }; // where the puck lies
    Object.assign(game.mallets[0], { x: 0, z: 0.95 });
    for (let t = 0; t < 8; t++) {
      if (t < 2) Object.assign(game.puck, { ...at, vx: 0, vz: 0 });
      const before = game.puck.z;
      game.tick(1 / 20, { x: 0, z: 0.1 });
      if (game.mallets[0].z < game.puck.z && before < game.mallets[0].z + 0.5) through++;
    }
    assert.ok(game.puck.z < 0.35, "it was hit");
  }
  assert.equal(through, 0);
});
