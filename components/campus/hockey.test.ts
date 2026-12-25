import assert from "node:assert/strict";
// @ts-expect-error Node has it, its types here are older
import { registerHooks } from "node:module";
import { test } from "node:test";

// hockey.ts needs others while it runs, and Node wants to see the .ts that tsconfig doesn't allow
type Next = (name: string, context: object) => object;
registerHooks({ resolve: (name: string, context: object, next: Next) => next(/^\.\/[\w-]+$/.test(name) ? `${name}.ts` : name, context) });
// @ts-expect-error same
const { createHockey, POINTS }: typeof import("./hockey") = await import("./hockey.ts");

let seed = 5;
Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const question = { id: "q", ask: "x + 1 = 3", why: "3 − 1 = 2", options: [{ text: "4", hint: "no" }, { text: "2" }, { text: "3", hint: "no" }] };

/** A whole match. `good` is how well you play, 0 to 1, and `knows` how often you are right. */
function play({ good = 0.5, knows = 0.85, skill = 0.3 }) {
  const game = createHockey(() => question, skill);
  const { puck } = game;
  let eye = 0; // where you think it is: a bit behind
  let [asks, goals, off] = [0, 0, 0];
  for (let t = 0; t < 500; t += 1 / 60) {
    if (game.held) game.leave();
    if (game.asking) {
      asks++;
      if (!game.asking.by) goals++;
      game.answer(Math.random() < knows ? 1 : 0);
    }
    if (Math.random() < 1 / 60) off = (Math.random() - 0.5) * 0.3 * (1 - good);
    if (game.over) return { won: game.score[0] === POINTS, t, asks, goals };
    eye += (puck.x - eye) * (0.06 + 0.12 * good);
    const mine = puck.z > 0.02;
    const to = mine && puck.z < game.mallets[0].z && Math.hypot(puck.vx, puck.vz) < 1.4 ? { x: puck.x + off, z: puck.z } : { x: Math.max(-0.2, Math.min(0.2, eye + off)), z: 0.85 };
    const now = game.mallets[0];
    const reach = (1 + good * 2) / 60; // hands aren't endlessly fast
    const far = Math.hypot(to.x - now.x, to.z - now.z);
    const k = Math.min(1, reach / Math.max(0.001, far));
    for (const n of game.tick(1 / 60, { x: now.x + (to.x - now.x) * k, z: now.z + (to.z - now.z) * k })) if (n.kind === "goal") off = 0;
    assert.ok(Number.isFinite(puck.x + puck.z) && Math.abs(puck.x) < 0.56 && Math.abs(puck.z) < 1.2, `the puck stays on the table: ${puck.x}, ${puck.z}`);
  }
  return { won: false, t: 500, asks, goals };
}
const many = (how: Parameters<typeof play>[0], games = 24) => {
  const all = Array.from({ length: games }, () => play(how));
  const mean = (key: "t" | "asks" | "goals") => all.reduce((sum, g) => sum + g[key], 0) / games;
  return { wins: all.filter((g) => g.won).length / games, seconds: mean("t"), asks: mean("asks"), goals: mean("goals") };
};

test("a quick hand doesn't jump over the puck, also on a slow phone", () => {
  let through = 0;
  for (let i = 0; i < 40; i++) {
    const game = createHockey(() => question, 0);
    const at = { x: 0, z: 0.35 + i / 200 }; // where the puck lies
    Object.assign(game.mallets[0], { x: 0, z: 0.95 });
    for (let t = 0; t < 8; t++) {
      if (t < 2) Object.assign(game.puck, { ...at, vx: 0, vz: 0 });
      const before = game.puck.z;
      game.tick(1 / 20, { x: 0, z: 0.1 });
      if (game.mallets[0].z < game.puck.z && before < game.mallets[0].z + 0.5) through++;
    }
  }
  assert.equal(through, 0);
});

test("knowing wins against a better player, and playing well alone doesn't", () => {
  const [knows, plays] = [many({ good: 0.2, knows: 0.9 }), many({ good: 0.9, knows: 0.33 })];
  if (process.env.SHOW) for (const skill of [0, 0.3, 0.6, 1]) for (const how of [{}, { good: 0.1 }, { knows: 0.6 }, { knows: 0.33 }]) console.log(skill, JSON.stringify(how), JSON.stringify(many({ ...how, skill })));
  assert.ok(knows.wins > 0.75 && plays.wins < 0.5, `${JSON.stringify(knows)} ${JSON.stringify(plays)}`);
  assert.ok(knows.seconds < 300, `${knows.seconds} s`);
});
