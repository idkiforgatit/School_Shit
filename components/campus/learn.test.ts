import assert from "node:assert/strict";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import { test } from "node:test";

// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\.?\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { drawRepeat, drawTest, dueMistakes, gradeOf, handIn, isRight, NOTHING, partsOf, pointsOf, practised, readLearned, readTest, standing, tried } = await import("./learn");
const { dayOf } = await import("./laptop/leitner");
type Course = import("./learn").Course;
type Test = ReturnType<typeof drawTest>;

/** Two units with `many` questions each. */
function course(id: string, many = 9): Course {
  const turn = [0, 0];
  return {
    id, name: id.toUpperCase(), count: many * 2,
    units: ["One", "Two"].map((title, i) => ({ key: `${id}/${i}`, title, say: ["It is so."] })),
    ask(unit) {
      const i = turn[unit]++ % many;
      return { id: `${id}/${unit}/${i}`, unit, ask: `${id} ${unit}.${i}?`, why: "Because.", options: ["yes", "a", "b", "c", "d"].map((text, n) => ({ text, ...(n ? { hint: `Not ${text}.` } : {}) })) };
    },
  };
}

test("you can do it with four of the last five, and ten are enough", () => {
  const [y, n] = [true, false];
  assert.deepEqual([[], [y, y, y, y], [y, y, y, y, y], [n, y, y, y, y], [n, n, y, y, y], [n, n, y, y, y, y]].map(standing), ["going", "going", "passed", "passed", "going", "passed"]);
  assert.equal(standing([y, n, y, n, y, n, y, n, y, n]), "stuck");
});

test("a unit you know comes back after longer and longer, and not sooner when you do it again", () => {
  let now = practised(NOTHING, "a/0", true, 100);
  assert.deepEqual(now.units["a/0"], { box: 2, due: 101 });
  assert.equal(practised(now, "a/0", true, 100), now);
  now = practised(now, "a/0", true, 101);
  assert.deepEqual(now.units["a/0"], { box: 3, due: 104 });
  assert.deepEqual(practised(now, "a/0", false, 102).units["a/0"], { box: 1, due: 102 });
});

test("a mistake stays until it was right on two days", () => {
  const probe = course("a").ask(0, 1);
  let now = tried(NOTHING, probe, true, 100);
  assert.equal(now, NOTHING);
  now = tried(now, probe, false, 100);
  now = tried(now, probe, false, 100);
  assert.equal(dueMistakes(now, 100).length, 1);
  now = tried(now, probe, true, 100);
  assert.deepEqual([dueMistakes(now, 100).length, dueMistakes(now, 101).length], [0, 1]);
  assert.equal(tried(now, probe, true, 100), now); // the same day doesn't count twice
  assert.equal(tried(now, probe, true, 101).missed.length, 0);
});

test("what is back is asked mixed, three about each", () => {
  const line = drawRepeat(course("a"), ["a/1", "a/0", "gone/3"]);
  assert.deepEqual([line.length, line.filter((p) => p.unit === 0).length, new Set(line.map((p) => p.id)).size], [6, 3, 6]);
  assert.ok(line.every((p, i) => !i || p.unit !== line[i - 1].unit));
});

test("a test asks evenly and never twice, with four answers", () => {
  const made = drawTest(course("a"), 10);
  assert.deepEqual([made.name, made.about, made.questions.length], ["A", "a", 10]);
  assert.equal(new Set(made.questions.map((q) => q.id)).size, 10);
  for (const name of ["One", "Two"]) assert.equal(made.questions.filter((q) => q.unitName === name).length, 5);
  assert.ok(made.questions.every((q) => q.options.length === 4 && q.options.filter((o) => o.hint === undefined).length === 1));
  assert.equal(drawTest(course("a", 3), 30).questions.length, 6); // that is all there is
});

const answered = (many: number, right: number): Test => {
  const made = drawTest(course("a"), many);
  return { ...made, picks: made.questions.map((q, i) => (i === many - 1 ? null : q.options.findIndex((o) => (o.hint === undefined) === i < right))) };
};
test("a grade out of 100, an empty one is wrong, and what was wrong goes to your mistakes", () => {
  const done = answered(10, 7);
  assert.deepEqual([pointsOf(done), gradeOf(7, 10), isRight(done, 9)], [7, 70, false]);
  const parts = partsOf(done);
  assert.deepEqual([parts.reduce((sum, p) => sum + p.of, 0), parts.reduce((sum, p) => sum + p.right, 0)], [10, 7]);
  assert.ok(parts[0].right / parts[0].of <= parts[1].right / parts[1].of);
  const at = Date.now();
  const after = handIn(NOTHING, done, at);
  assert.equal(dueMistakes(after, dayOf(new Date(at))).length, 3);
  assert.deepEqual(after.grades, [{ course: "a", name: "A", right: 7, of: 10, at }]);
});

test("what was saved comes back the same, and broken things don't", () => {
  const sat = answered(10, 4);
  assert.deepEqual(readTest(JSON.parse(JSON.stringify(sat))), JSON.parse(JSON.stringify(sat)));
  const learned = JSON.parse(JSON.stringify(handIn(practised(NOTHING, "a/0", true, 5), sat, 9)));
  assert.deepEqual(readLearned(learned), learned);
  for (const bad of [null, 1, "x", [], {}, { ...sat, questions: [] }, { ...sat, picks: [1] }, { ...sat, picks: sat.picks.map(() => 9) }, { ...sat, questions: [{}] }]) assert.equal(readTest(bad), undefined);
  assert.deepEqual(readLearned({ units: { a: { box: 9, due: 1 }, b: 3 }, missed: [{ probe: {} }, 4], grades: [{ name: "x" }] }), NOTHING);
});
