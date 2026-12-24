import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error Node needs the .ts extension, which tsconfig doesn't allow in imports
import { cardTopic, createQuiz, type Question, rightAnswer, TOPICS } from "./questions.ts";

const js = (text: string) => text.replaceAll("−", "-");

test("every question has three different options, one right, and a hint for each wrong one", () => {
  for (const topic of TOPICS)
    for (let level = 1; level <= 5; level++)
      for (let i = 0; i < 400; i++) {
        const q: Question = topic.make(level);
        assert.equal(new Set(q.options.map((o) => o.text)).size, 3, q.ask);
        assert.equal(q.options.filter((o) => !o.hint).length, 1, q.ask);
        assert.doesNotMatch(JSON.stringify(q), /NaN|undefined|Infinity|\+ -|\+ −|\d\.\d{3}/, q.ask);
      }
});

test("the right answer solves the equation, and the wrong ones don't", () => {
  for (let i = 0; i < 2000; i++) {
    const q: Question = TOPICS[0].make(1 + (i % 5));
    const [left, right] = js(q.ask).replaceAll("÷", "/").replace(/(\d)(x|\()/g, "$1*$2").split("=");
    for (const { text, hint } of q.options) {
      const x = Number(js(text));
      const solved = Math.abs(new Function("x", `return ${left} - (${right})`)(x)) < 1e-9;
      assert.equal(solved, !hint, `${q.ask}, x = ${text}`);
    }
  }
});

test("the right percentage is right", () => {
  for (let i = 0; i < 1000; i++) {
    const q: Question = TOPICS[1].make(1 + (i % 5));
    const [percent, whole] = q.ask.split("% of ").map(Number);
    assert.equal(Number(rightAnswer(q)), (percent * whole) / 100, q.ask);
  }
});

test("your own cards need three different short answers", () => {
  const card = (front: string, back: string) => ({ id: front, front, back });
  assert.equal(cardTopic("d", "D", [card("a", "1"), card("b", "1"), card("c", "2")]), undefined);
  const q: Question = cardTopic("d", "D", [card("Na", "Sodium\nfrom natrium"), card("K", "Potassium"), card("Fe", "Iron")])!.make(1);
  assert.equal(q.options.length, 3);
  assert.ok(q.options.every((o) => !o.text.includes("\n")));
});

test("a question you missed comes back two questions later", () => {
  const quiz = createQuiz(TOPICS[0], 3);
  const missed = quiz.next();
  quiz.answered(missed, false);
  assert.equal(quiz.level, 2);
  assert.notEqual(quiz.next().id, missed.id);
  quiz.next();
  assert.equal(quiz.next().id, missed.id);
});
