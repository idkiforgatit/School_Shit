import assert from "node:assert/strict";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { Question } from "./questions";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { createRail, GATES } = await import("./rail");
const { createRider, inOrder, readQuestions, writeQuestions } = await import("./race");

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const questions: Question[] = Array.from({ length: GATES }, (_, i) => ({ id: `${i}`, ask: `${i} + 3`, why: `It is ${i + 3}`, options: [0, 1, 2].map((k) => ({ text: `${i + 3 + k}`, ...(k && { hint: "Count again." }) })) }));

test("questions get to friends whole, and nothing else gets in", () => {
  const got = readQuestions(writeQuestions(questions))!;
  assert.deepEqual(got.map(({ ask, why, options }) => ({ ask, why, options })), questions.map(({ ask, why, options }) => ({ ask, why, options })));
  assert.ok(writeQuestions(questions, 200).length <= 200);
  for (const bad of ["", "[]", "{}", "[1]", '[["a","b",[["1"],["2"],["3"]]]]', '[["a","b",[["1"],["2","x"]]]]', '[["a",5,[["1"],["2","x"],["3","x"]]]]']) assert.equal(readQuestions(bad), undefined, bad);
});

test("the same luck gives everybody the same line, and Blot can't end a race", () => {
  const next = () => questions[0];
  const [a, b] = [1, 1].map(() => createRail({ next, skill: 0.3, race: true, luck: seeded(77) }));
  assert.deepEqual(a.items, b.items);
  assert.ok(a.items.some((i) => i.kind === "train") && a.jumps.length > 2);
  let caught = 0;
  for (let t = 0; t < 900 && !a.over; t += 1 / 30) {
    if (a.asking) a.take(1); // always wrong
    caught += a.tick(1 / 30, false).filter((n) => n.kind === "caught").length;
    assert.ok(!a.held);
  }
  assert.ok(a.over === "won" && caught > 0, `${a.over} ${caught}`);
});

test("the computer rides to the end, better with more skill", () => {
  const time = (skill: number) => {
    let sum = 0;
    for (let game = 1; game <= 12; game++) {
      let i = 0;
      const rail = createRail({ next: () => questions[i++ % GATES], skill: 0.3, race: true, luck: seeded(game) });
      const ride = createRider(rail, skill, seeded(game * 31));
      let t = 0;
      for (; t < 400 && !rail.over; t += 1 / 30) rail.tick(1 / 30, ride(1 / 30));
      assert.equal(rail.over, "won");
      sum += t / 12;
    }
    return sum;
  };
  const [slow, fast] = [time(0), time(1)];
  assert.ok(slow > fast + 8 && fast > 70 && slow < 220, `${slow} ${fast}`);
  assert.deepEqual(inOrder([{ far: 5 }, { far: 9, ms: 90 }, { far: 7 }, { far: 9, ms: 80 }]).map((r) => r.ms ?? r.far), [80, 90, 7, 5]);
});
