import assert from "node:assert/strict";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import { test } from "node:test";

// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { classCourse, countOf, once, readOutline, readPart, sheetOf, studyTopic } = await import("./study");
const { createQuiz } = await import("./questions");

const wrong = [{ text: "Na", hint: "That is sodium." }, { text: "Cl", hint: "That is chlorine." }];
const ask = (i: number, level = 3) => ({ level, ask: `Ask ${i}?`, right: "H₂O", wrong, why: "Two and one." });

test("what doesn't fit in a game is left out", () => {
  const { questions } = readPart({
    questions: [
      ask(1), ask(1), // the same one twice
      { ...ask(2), ask: "x".repeat(200) }, { ...ask(3), wrong: wrong.slice(1) }, { ...ask(4), right: "na" }, { ...ask(5), why: "" }, "no", null,
      { ...ask(6), level: 9, wrong: [wrong[0], { text: "Cl", hint: "y".repeat(400) }] },
    ],
  }, 0);
  assert.deepEqual(questions.map((q) => [q.ask, q.level]), [["Ask 1?", 3], ["Ask 6?", 5]]);
  assert.match(questions[1].options[2].hint!, /once more/);
  assert.match(readPart({ questions: [{ ...ask(1), ask: "כמה?", wrong: [{ text: "Na" }, { text: "Cl" }] }] }, 0).questions[0].options[1].hint!, /^לא בדיוק/);
  const outline = readOutline({
    title: " Water\n and salt ",
    units: [{ title: "", say: ["no title"] }, { title: "Water", say: ["It is wet.", ""], example: "What is it?", steps: [{ say: "Look", board: "H₂O" }, { say: "Say it", board: "" }] }, { title: "long ".repeat(12), say: ["It is salty."], example: "", steps: [] }, null],
    riddles: [{ ask: "Who?", clues: ["a", "b", "c"], right: "me", wrong, why: "z" }, { ask: "Who?", clues: ["a", "b"], right: "me", wrong, why: "z" }],
    lesson: [{ say: "Hi", board: "", right: "", wrong: [] }, { say: "Ask", board: "H₂O", right: "yes", wrong }, { say: "Yes", board: "x".repeat(40), right: "", wrong: [] }, { say: "And?", board: "", right: "yes", wrong }],
  });
  assert.equal(outline.title, "Water and salt");
  assert.equal(readOutline({ title: "כמה CO₂ ו־Na⁺ יש?" }).title, "כמה \u2066CO₂\u2069 ו־\u2066Na⁺\u2069 יש?"); // or they would stand the wrong way round
  assert.deepEqual(outline.units.map((u) => [u.title.slice(0, 5), u.say, u.example?.steps.length]), [["Water", ["It is wet."], 2], ["long ", ["It is salty."], undefined]]); // a long title is cut, or its part of the material is gone
  assert.equal(readOutline({ units: Array(30).fill({ title: "Again", say: ["More."] }) }).units.length, 10);
  assert.equal(outline.riddles.length, 1);
  assert.deepEqual(outline.lesson.map((b) => b.say), ["Hi", "Ask", "Yes"]); // never ends on a question
  assert.deepEqual([outline.lesson[1].answers!.length, outline.lesson[2].board], [3, undefined]);
  for (const bad of [undefined, null, 3, "x", [], { units: 3, questions: 3, riddles: {}, lesson: [1] }]) {
    assert.deepEqual(readOutline(bad), { title: "", units: [], riddles: [], lesson: [] });
    assert.deepEqual(readPart(bad, 0), { questions: [], exam: [] });
  }
});

test("a question stays when somebody who isn't told the answer comes to the same one", () => {
  const part = readPart({ questions: [1, 2, 3].map((i) => ask(i)), exam: [4, 5].map((i) => ask(i)) }, 0);
  const sheet = sheetOf(part);
  const asked = sheet.text.split("\n\n");
  assert.deepEqual(asked.map((q) => q.split("\n")[0]), [1, 2, 3, 4, 5].map((i) => `Question ${i}: Ask ${i}?`));
  assert.ok(!/sodium|Two and one/.test(sheet.text)); // nothing that gives it away
  const right = asked.map((q) => q.split("\n").findIndex((line) => line.endsWith("H₂O"))); // the first line is the question
  const answers = right.map((option, i) => ({ question: i + 1, option }));
  const left = (answers: unknown) => { const { questions, exam } = sheet.agreed(answers); return [...questions, ...exam].map((q) => q.ask.slice(4, 5)).join(""); };
  assert.equal(left(answers), "12345");
  assert.equal(left(answers.map((a) => (a.question === 2 ? { ...a, option: (a.option % 3) + 1 } : a.question === 4 ? { ...a, option: 0 } : a))), "135"); // another one, and none of them
  assert.equal(left(answers.slice(0, 1)), "12345"); // left out
  for (const bad of [undefined, null, "x", [1], [{ question: 9, option: 1 }]]) assert.equal(left(bad), "12345");
});

test("material becomes a course: units with questions of their own, or one when it is from before", () => {
  const units = ["Water", "Salt", "Air"].map((title) => ({ title, say: [`This is ${title}.`] }));
  const parts = [readPart({ questions: [1, 2, 3, 4].map((i) => ask(i)), exam: [1, 5].map((i) => ({ ...ask(i), ask: `${"long ".repeat(40)}${i}?` })) }, 0), readPart({ questions: [1, 6].map((i) => ask(i)) }, 1), readPart({ exam: [1, 2, 3, 4].map((i) => ask(i)) }, 2)];
  const made = { units, riddles: [], lesson: [], questions: once(parts.flatMap((p) => p.questions)), exam: once(parts.flatMap((p) => p.exam)) };
  assert.deepEqual(made.questions.map((q) => q.unit), [0, 0, 0, 0, 1]); // the same question about two units is asked once
  assert.equal(countOf(made), 11);
  assert.equal(new Set([...parts.flatMap((p) => p.questions), ...made.exam].map((q) => q.id)).size, 12);
  // As it is on the disk of who had it before: a list of questions, and then units with an exam
  const was = (i: number, unit?: number) => ({ id: `${i} Ask ${i}?`, ask: `Ask ${i}?`, why: "So.", level: 3, unit, options: [{ text: "H₂O" }, ...wrong] });
  const first = { questions: [1, 2, 3].map((i) => was(i)), riddles: [], lesson: [] };
  const second = { questions: [1, 2, 3].map((i) => was(i, 1)), exam: [4].map((i) => was(i, 1)), units: units.slice(0, 2), riddles: [], lesson: [] };
  assert.deepEqual([countOf(first), countOf(second)], [3, 4]);
  const course = classCourse("c", "Chemistry", [{ id: "a", title: "New" }, { id: "b", title: "Old" }, { id: "c", title: "Less old" }], [made, first, second]);
  assert.deepEqual(course.units.map((u) => [u.key, u.title]), [["a/0", "Water"], ["a/2", "Air"], ["b/0", "Old"], ["c/1", "Salt"]]); // too little about salt in the new one
  assert.equal(course.count, 6 + 4 + 3 + 4);
  assert.equal(new Set([1, 2, 3].map(() => course.ask(2, 2).id)).size, 3);
  // A test asks the real ones, and the short ones only where there are no others
  assert.deepEqual([1, 2, 3].map((level) => /^long/.test(course.ask(0, level, true).ask)), [true, true, true]);
  assert.ok(course.ask(2, 1, true).ask);
});

test("everything comes once before anything comes again, near your level first", () => {
  const { questions } = readPart({ questions: Array.from({ length: 10 }, (_, i) => ask(i, 1 + (i % 5))) }, 0);
  const topic = studyTopic("a", "A", questions);
  const got = Array.from({ length: 10 }, () => topic.make(5));
  assert.equal(new Set(got.map((q) => q.id)).size, 10);
  assert.deepEqual(got.slice(0, 2).map((q) => (q as { level?: number }).level), [5, 5]);
  const quiz = createQuiz(studyTopic("b", "B", questions.slice(0, 3)), 2);
  for (let i = 0; i < 30; i++) quiz.answered(quiz.next(), i % 2 > 0);
});
