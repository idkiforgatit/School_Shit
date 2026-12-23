import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error Node needs the .ts extension, which tsconfig doesn't allow in imports
import { boardLines, lesson, START } from "./lesson.ts";
import type { LessonAction, LessonState } from "./lesson";

const play = (...actions: LessonAction[]): LessonState => actions.reduce(lesson, START);

test("a wrong answer gives a hint and lets you try again", () => {
  const state = play("next", "hand", { answer: "Divide by 3" });
  assert.match(state.say, /messy fractions/);
  assert.equal(state.beat, 1);
  assert.deepEqual(boardLines(lesson(state, { answer: "Subtract 5" }).beat), ["3x + 5 = 20", "3x = 15"]);
});

test("the right answers reach x = 5, and restart clears the board", () => {
  const end = play("next", "hand", { answer: "Subtract 5" }, "next", "hand", { answer: "Divide by 3" });
  assert.deepEqual(boardLines(end.beat), ["3x + 5 = 20", "3x = 15", "x = 5"]);
  assert.equal(lesson(end, "next"), end);
  assert.deepEqual(boardLines(lesson(end, "restart").beat), ["3x + 5 = 20"]);
});

test("questions wait for the student, even when a friend raises a hand", () => {
  const state = play("next", "next", "wait", "next", { answer: "Subtract 5" });
  assert.equal(state.beat, 1);
  assert.equal(state.friend, "Maya");
});
