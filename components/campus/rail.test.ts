import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error Node needs the .ts extension, which tsconfig doesn't allow in imports
import { createRail, GATES, type News } from "./rail.ts";

// The same luck every time
let seed = 11;
Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
let made = 0;
const question = () => {
  const right = Math.floor(Math.random() * 3);
  return { id: `q${made++}`, ask: "7x − 5 = 3x + 11", why: "4x = 16, so x = 4", options: [0, 1, 2].map((i) => ({ text: `${i + 4}`, hint: i === right ? undefined : "Look at the sign." })) };
};

/** A whole ride. `knows` is how often you are right, `thinks` for how many seconds, `sees` how often you get out of the way. */
function ride({ knows = 0.85, thinks = 4, sees = 0.9, skill = 0.25, go = true, quiet = false }) {
  const rail = createRail({ next: question, skill, quiet });
  const seen = { ask: 0, right: 0, wrong: 0, bump: 0, light: 0, near: 0, caught: 0, over: 0 };
  let [since, pick, watched] = [0, -1, -1];
  for (let t = 0; t < 400; t += 1 / 30) {
    since += 1 / 30;
    const { asking } = rail;
    if (asking && pick < 0 && since > thinks) {
      const right = asking.question.options.findIndex((o: { hint?: string }) => !o.hint);
      pick = Math.random() < knows ? right : (right + 1 + Math.floor(Math.random() * 2)) % 3;
      rail.take(pick);
    }
    const ahead = asking ? undefined : rail.items.find((o) => o.kind === "light" && !o.gone && o.at > rail.at);
    if (ahead && ahead.at !== watched && ahead.at - rail.at < 16) {
      watched = ahead.at;
      if (Math.random() < sees) rail.take(ahead.lane);
    }
    if (rail.held) rail.leave();
    for (const news of rail.tick(1 / 30, go && pick >= 0) as News[]) {
      seen[news.kind]++;
      if (news.kind === "ask") [since, pick] = [0, -1];
      if (news.kind === "over") return { won: news.won, t, gap: rail.gap, ...seen };
    }
    assert.ok(Number.isFinite(rail.at + rail.gap + rail.speed) && rail.side >= 0 && rail.side <= 2);
  }
  return { won: false, t: 400, gap: 0, ...seen };
}
const many = (how: Parameters<typeof ride>[0], games = 120) => {
  const all = Array.from({ length: games }, () => ride(how));
  return { wins: all.filter((r) => r.won).length / games, seconds: all.reduce((sum, r) => sum + r.t, 0) / games };
};

test("knowing the answers gets you away, guessing doesn't", () => {
  const [good, some, guess, quick] = [many({}), many({ knows: 0.6 }), many({ knows: 0.33 }), many({ knows: 0.33, thinks: 0.4 })];
  const slow = many({ thinks: 10, go: false });
  const found = `slow: ${slow.wins}, 85 %: ${good.wins}, 60 %: ${some.wins}, guessing: ${guess.wins}, at once: ${quick.wins}`;
  assert.ok(good.wins > 0.8 && some.wins > 0.25 && some.wins < 0.65 && guess.wins < 0.08 && quick.wins < 0.12 && slow.wins > 0.55, found);
  if (process.env.SHOW) for (const skill of [0, 0.25, 0.5, 1]) for (const how of [{}, { knows: 0.95 }, { knows: 0.6 }, { knows: 0.33 }, { thinks: 10, go: false }, { thinks: 10, go: false, knows: 0.95 }, { sees: 0.4 }, { knows: 0.33, thinks: 0.4 }]) console.log(skill, JSON.stringify(how), JSON.stringify(many({ ...how, skill })));
});

test("a ride takes about two minutes, asks at every wall, and a quiet one asks nothing", () => {
  const all = ride({ knows: 1 });
  assert.ok(all.won && all.ask === GATES && all.right === GATES && all.t > 70 && all.t < 170, JSON.stringify(all));
  const calm = ride({ quiet: true });
  assert.ok(calm.won && !calm.ask && !calm.bump && calm.light > 10 && calm.t < 80, JSON.stringify(calm));
});

test("after a crash it waits until you have read why, and a question you missed is worth more", () => {
  const same = question();
  const rail = createRail({ next: () => same, skill: 0.2 });
  const right = same.options.findIndex((o) => !o.hint);
  const until = (kind: News["kind"], lane: number) => {
    for (let i = 0; i < 3000; i++) {
      const open = rail.items.find((o) => o.kind === "light" && !o.gone && o.at > rail.at);
      rail.take(rail.asking || !open ? lane : open.lane);
      const news = (rail.tick(1 / 30, true) as News[]).find((n) => n.kind === kind);
      if (news) return news;
    }
    assert.fail(`no ${kind}`);
  };
  until("wrong", (right + 1) % 3);
  for (let i = 0; i < 60; i++) rail.tick(1 / 30, false);
  const { at, gap } = rail;
  assert.ok(rail.held);
  for (let i = 0; i < 90; i++) rail.tick(1 / 30, false);
  assert.ok(rail.at === at && rail.gap === gap, "nothing moves");
  rail.leave();
  const news = until("right", right);
  assert.ok(news.kind === "right" && news.again);
});

test("every row of blocks leaves a way", () => {
  for (let i = 0; i < 50; i++) {
    const rows = Map.groupBy(createRail({ next: question, skill: 0 }).items.filter((o) => o.kind === "block"), (o) => o.at);
    for (const [at, row] of rows) assert.ok(row.length < 3, `${at}`);
  }
});

test("changing tracks never slows you down: not for what you jump off or over, nor while it asks", () => {
  for (let i = 0; i < 40; i++) {
    const rail = createRail({ next: question, skill: 0, race: true });
    const block = rail.items.find((o) => o.kind === "block")!;
    const free = [0, 1, 2].find((l) => !rail.items.some((o) => o.kind !== "light" && o.at === block.at && o.lane === l))!;
    rail.take(block.lane);
    while (block.at - rail.at > 0.8) rail.tick(1 / 60, false);
    const { speed } = rail;
    rail.take(free); // at the last moment
    for (let t = 0; t < 30; t++) assert.ok(!(rail.tick(1 / 60, false) as News[]).some((n) => n.kind === "bump"), "it still crashed");
    assert.ok(rail.speed >= speed - 0.1, `${speed} to ${rail.speed}`);
    while (!rail.asking) rail.tick(1 / 60, false);
    for (let t = 0; t < 90; t++) rail.tick(1 / 60, false);
    const slow = rail.speed;
    rail.take((rail.lane + 1) % 3);
    for (let t = 0; t < 60; t++) rail.tick(1 / 60, false);
    assert.ok(rail.speed > slow, `${slow} to ${rail.speed} at a question`);
  }
});
