import assert from "node:assert/strict";
// @ts-expect-error Node has it, its types here are older
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { Hunt, News } from "./hunt";
import type { Solid, Spot2 } from "./walk";

// hunt.ts needs walk.ts while it runs, and Node wants to see the .ts that tsconfig doesn't allow
type Next = (name: string, context: object) => object;
registerHooks({ resolve: (name: string, context: object, next: Next) => next(name === "./walk" ? "./walk.ts" : name, context) });
// @ts-expect-error same
const { createHunt, HEARTS }: typeof import("./hunt") = await import("./hunt.ts");
// @ts-expect-error same
const { edges, FUSES, HIDES, wallSolids }: typeof import("./plan") = await import("./plan.ts");
// @ts-expect-error same
const { route, walk }: typeof import("./walk") = await import("./walk.ts");

const box = (x0: number, x1: number, z0: number, z1: number): Solid => ({ x0, x1, z0, z1 });
const furniture = [
  box(-3.85, -1.36, -5.2, -4.2), box(-3.1, -2.1, -3.3, -2.2), box(-5.2, -2.6, 2, 3.5), box(0.75, 2.75, 3.05, 3.95), box(3.75, 5.75, 3.05, 3.95), box(6.75, 7.5, -3.5, 1.4), // lounge
  box(7.66, 8.12, -3.9, 0.9), box(10.5, 10.96, -3.4, -2.2), box(-4.3, -3.1, 5.04, 5.5), box(9.9, 10.34, -1.6, 0.4), // the lockers and a bench
  ...[13.7, 16, 18.3].flatMap((x) => [box(x - 0.6, x + 0.6, -1.9, -0.9), box(x - 0.6, x + 0.6, 0.3, 1.3)]), // desks
  box(18.59, 20.41, -4.82, -3.68), box(21.02, 21.5, -3.2, 3.2), box(20.75, 21.15, -5.15, -4.75), // the teacher's, a shelf and a plant: a narrow corner behind it
];
const solids = [...edges(), ...wallSolids(), ...furniture];
const shut = [...solids, box(-20, 30, -30, -5.6), box(-20, 30, 5.6, 25)]; // nobody goes out
const LAMPS = [[-4, -4.4], [6.2, -0.9], [3.2, 3.4], [9, 0.6], [12.8, -3.7], [18.6, 2.6]].map(([x, z]) => ({ x, z }));
const question = (id: string, right = 0, options = 3) => ({ id, ask: "7x − 5 = 3x + 11", why: "4x = 16, so x = 4", options: [0, 1, 2].slice(0, options).map((i) => ({ text: `${i + 4}`, hint: i === right ? undefined : "Look at the sign: undo − 5 on both sides." })) });

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const far = (a: Spot2, b: Spot2) => Math.hypot(a.x - b.x, a.z - b.z);
/** In front of a locker. */
const front = (i: number) => ({ x: HIDES[i].x + Math.sin(HIDES[i].turn) * 0.7, z: HIDES[i].z + Math.cos(HIDES[i].turn) * 0.7 });
const begin = (skill = 0.35, random = seeded(5), next = () => question("q"), all = solids) =>
  createHunt({ next, skill, solids: all, walls: wallSolids(), hides: HIDES, lamps: LAMPS, lit: 3, start: FUSES, random });
/** Lets time go by until something happens. Gives the news of that moment, or fails. */
function until(hunt: Hunt, kind: News["kind"], you: Spot2 & { pace?: number }, seconds = 25) {
  for (let t = 0; t < seconds; t += 0.05) {
    const news = hunt.tick(0.05, { pace: 0, ...you });
    if (news.some((n) => n.kind === kind)) return news;
  }
  assert.fail(`no ${kind} in ${seconds} s, but ${hunt.blot.mode}`);
}
/** Until it asks, and a moment more: a tap in the first half second doesn't count. */
function asked(hunt: Hunt, you: Spot2, seconds?: number) {
  until(hunt, "ask", you, seconds);
  wait(hunt, 0.6, you);
}
const wait = (hunt: Hunt, seconds: number, you: Spot2) => Array.from({ length: seconds * 20 }, () => hunt.tick(0.05, { ...you, pace: 0 })).flat();

/** Plays a whole hunt. `knows` is how often you are right at once, and you think for `thinks` seconds, more or less. */
function play(seed: number, skill: number, knows: number, thinks = 6, hides = true) {
  const random = seeded(seed * 7919 + 1);
  let asks = 0;
  let chases = 0;
  const hunt = begin(skill, random, () => question(`${++asks}`, Math.floor(random() * 3)), shut);
  let at: Spot2 = FUSES;
  let path: Spot2[] = [];
  let goal = at;
  let asked = 0; // seconds since it asked, or since you got into the locker
  let think = 0;
  let seen = false; // whether it was already up in the last frame
  const nearest = (spots: Spot2[]) => spots.sort((a, b) => far(a, at) - far(b, at))[0];
  for (let t = 0; t < 900; t += 0.05) {
    const { blot, asking } = hunt;
    const away = blot.mode === "gone" || blot.mode === "flee";
    let pace = 0;
    asked += 0.05;
    if (asking) {
      const right = asking.question.options.findIndex((o) => !o.hint);
      const wrong = [0, 1, 2].find((i) => i !== right && !asking.out.includes(i))!;
      if (asked > think) hunt.answer(random() < (asking.out.length ? 0.25 + knows * 0.75 : knows) ? right : wrong);
    } else if (hunt.hidden !== undefined) {
      if (think && away && asked > think + 1.5) {
        at = front(hunt.hidden);
        hunt.leave();
      }
    } else if (!hunt.held) {
      const locker = nearest(HIDES.map((_, i) => i).filter(hunt.free).map(front));
      const loose = hunt.light ?? (hunt.carrying ? nearest(LAMPS.filter((_, i) => !hunt.lit[i])) : undefined);
      const flees = hides && blot.mode === "chase" && far(blot, at) < 5 && (!loose || far(locker, at) < far(loose, at));
      const to = loose && !flees ? loose : hides ? locker : nearest(LAMPS.filter((_, i) => !hunt.lit[i]));
      if (far(goal, to) > 0.1) [goal, path] = [to, route(at, to, shut) ?? []];
      pace = away || blot.mode === "chase" ? 3.9 : 1.8;
      for (let step = pace * 0.8 * 0.05; step > 0 && path.length; ) {
        const gap = far(at, path[0]);
        const part = Math.min(1, step / Math.max(gap, 1e-6));
        at = { x: at.x + (path[0].x - at.x) * part, z: at.z + (path[0].z - at.z) * part };
        if (part === 1) path.shift();
        step -= gap;
      }
      if (hides && to === locker && far(at, locker) < 0.4) {
        hunt.hide(HIDES.findIndex((_, i) => far(front(i), locker) < 0.1));
        [at, think] = [HIDES[hunt.hidden!], 0];
      }
    }
    for (const news of hunt.tick(0.05, { ...at, pace })) {
      if (news.kind === "ask" || news.kind === "wrong") [asked, think] = [0, thinks * (0.6 + random() * 0.8)];
      if (news.kind === "seen") chases++;
      if (news.kind === "hurt" && hides) at = walk(at, 0.9, -0.9, solids);
      if (news.kind === "over") return { won: news.won, minutes: t / 60, asks, chases };
    }
    assert.ok(hunt.hearts >= 0 && hunt.hearts <= HEARTS && Number.isFinite(blot.x + blot.z + blot.turn));
    assert.ok(!hunt.over && (seen || !blot.up || blot.mode === "gone" || far(blot, at) > 7), `it came up ${far(blot, at)} m from you`);
    assert.ok(!solids.some((s) => blot.x > s.x0 && blot.x < s.x1 && blot.z > s.z0 && blot.z < s.z1), `inside something at ${blot.x}, ${blot.z}`);
    seen = blot.up > 0;
  }
  return { won: false, minutes: 15, asks, chases };
}
function many(skill: number, knows: number, thinks?: number, hides?: boolean, games = 8) {
  const all = Array.from({ length: games }, (_, i) => play(i + 20, skill, knows, thinks, hides));
  const mean = (key: "minutes" | "asks" | "chases") => all.reduce((sum, g) => sum + g[key], 0) / games;
  return { wins: all.filter((g) => g.won).length / games, minutes: mean("minutes"), asks: mean("asks"), chases: mean("chases") };
}

test("knowing the answers wins, guessing loses, hiding pays, and it does chase you", () => {
  const [sure, half] = [many(0.35, 0.85), many(0.35, 0.6)];
  assert.ok(sure.wins >= 0.75 && sure.wins > half.wins, `${sure.wins}, ${half.wins}`);
  assert.ok(half.minutes > 2 && half.minutes < 5 && half.asks > 6 && half.asks < 13, `${half.minutes} minutes, ${half.asks} questions`);
  assert.ok(sure.chases >= 2 && half.chases >= 2, `${sure.chases}, ${half.chases} chases`);
  const [open, strong, guess] = [many(0.35, 0.6, 6, false), many(1, 0.6), many(0, 1 / 3, 2, true, 12)];
  assert.ok(open.wins < half.wins, `${open.wins} in the open, ${half.wins} in lockers`);
  assert.ok(strong.wins < half.wins, `${strong.wins} against a strong one`);
  assert.ok(guess.wins < 0.2, `${guess.wins} guessing`);
});

test("in a locker it didn't see you get into you have two tries, and only the first gives a light", () => {
  const hunt = begin();
  hunt.hide(0);
  asked(hunt, HIDES[0]);
  assert.deepEqual([hunt.asking!.where, hunt.asking!.tries, far(hunt.blot, HIDES[0]) < 1.1], ["locker", 2, true]);
  hunt.leave();
  assert.equal(hunt.hidden, 0, "no way out while it asks");
  hunt.answer(1);
  hunt.answer(2); // the second tap of a panic
  assert.deepEqual(until(hunt, "wrong", HIDES[0]).length, 1);
  assert.deepEqual([hunt.asking!.out, hunt.hearts], [[1], HEARTS]);
  wait(hunt, 2, HIDES[0]);
  hunt.answer(0);
  const [right] = until(hunt, "right", HIDES[0]);
  assert.ok(right.kind === "right" && !right.light && !hunt.light);
  hunt.leave();
  assert.ok(!hunt.free(0) && hunt.free(1), "not the same one twice in a row");
});

test("a tap in the moment it asks doesn't count, and with one wrong option there is one try", () => {
  const hunt = begin();
  until(hunt, "ask", FUSES, 60);
  hunt.answer(1);
  assert.equal(hunt.hearts, HEARTS);
  for (const options of [1, 2]) {
    const few = begin(0.35, seeded(5), () => question("q", 0, options));
    few.hide(0);
    until(few, "ask", HIDES[0]);
    assert.equal(few.asking!.tries, 1);
    until(few, "hurt", HIDES[0], 60);
  }
});

test("too late is never worse than wrong: it crosses one out itself", () => {
  const hunt = begin();
  hunt.hide(0);
  asked(hunt, HIDES[0]);
  const [wrong] = until(hunt, "wrong", HIDES[0], 60);
  assert.ok(wrong.kind === "wrong" && !wrong.hint && hunt.asking!.out.length === 1 && hunt.hearts === HEARTS);
  const [hurt] = until(hunt, "hurt", HIDES[0], 60);
  assert.ok(hurt.kind === "hurt" && !hurt.hint && hunt.held && hunt.hidden === undefined);
  assert.equal(hunt.hearts, HEARTS - 1);
  asked(hunt, FUSES, 60);
});

test("in the open one try, and the light is where it melts. A lamp burns when you bring it there", () => {
  const hunt = begin();
  asked(hunt, FUSES, 60);
  assert.ok(hunt.held && hunt.asking!.where === "open" && hunt.asking!.tries === 1);
  assert.ok(Math.abs(far(hunt.blot, FUSES) - 0.9) < 0.1);
  hunt.answer(0);
  const [right] = until(hunt, "right", FUSES);
  assert.ok(right.kind === "right" && right.light && !hunt.light && !hunt.held);
  while (!hunt.light) hunt.tick(0.05, { ...FUSES, pace: 0 });
  assert.ok(far(hunt.light, FUSES) > 4 && route(FUSES, hunt.light, solids));
  until(hunt, "picked", hunt.light);
  assert.ok(hunt.carrying && !hunt.light);
  const [lamp] = until(hunt, "lamp", LAMPS[1]);
  assert.deepEqual([lamp, hunt.lit[1], hunt.carrying], [{ kind: "lamp", lamp: 1 }, true, false]);
});

test("a question you missed gives a heart back when you know it later", () => {
  const hunt = begin();
  asked(hunt, FUSES, 60);
  hunt.answer(1);
  until(hunt, "hurt", FUSES);
  assert.equal(hunt.hearts, HEARTS - 1);
  asked(hunt, FUSES, 60);
  hunt.answer(0);
  until(hunt, "right", FUSES);
  assert.equal(hunt.hearts, HEARTS);
});

test("it finds you everywhere, also in the yard and when you run round, and always gets away", () => {
  for (const spot of [{ x: -12, z: -24 }, { x: 26, z: 12 }, { x: 24, z: 0 }, { x: 20.5, z: 4.5 }, { x: -6.9, z: -4.9 }, { x: 3, z: 0 }, { x: 5, z: -2 }, { x: 20.9, z: -3.9 }]) {
    const hunt = begin();
    asked(hunt, spot, 60);
    hunt.answer(0);
    asked(hunt, spot, 60);
  }
  const hunt = begin();
  let t = 0;
  const round = () => ({ x: 4 + Math.cos(t * 0.39) * 10, z: -15.5 + Math.sin(t * 0.39) * 8, pace: 3.9 });
  while (t < 90 && !hunt.tick(0.05, round()).some((n) => n.kind === "ask")) t += 0.05;
  assert.ok(t < 90, "you can't run away for ever");
});
