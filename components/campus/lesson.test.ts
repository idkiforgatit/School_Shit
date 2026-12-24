import assert from "node:assert/strict";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { Beat, LessonAction, LessonState } from "./lesson";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { boardLines, lesson, ourBeats, START } = await import("./lesson");
const { speak } = await import("./say");

const play = (...actions: LessonAction[]): LessonState => actions.reduce(lesson, START);

test("a wrong answer gives a hint and lets you try again", () => {
  const state = play("next", "hand", { answer: "Divide by 3" });
  assert.match(state.say, /messy fractions/);
  assert.equal(state.beat, 1);
  assert.deepEqual(boardLines(lesson(state, { answer: "Subtract 5" })), ["3x + 5 = 20", "3x = 15"]);
});

test("the right answers reach x = 5, and restart clears the board", () => {
  const end = play("next", "hand", { answer: "Subtract 5" }, "next", "hand", { answer: "Divide by 3" });
  assert.deepEqual(boardLines(end), ["3x + 5 = 20", "3x = 15", "x = 5"]);
  assert.equal(lesson(end, "next"), end);
  assert.deepEqual(boardLines(lesson(end, "restart")), ["3x + 5 = 20"]);
});

test("questions wait for the student, even when a friend raises a hand", () => {
  const state = play("next", "next", "wait", "next", { answer: "Subtract 5" });
  assert.equal(state.beat, 1);
  assert.equal(state.friend, "Maya");
});

test("another lesson starts at its beginning, and the board keeps three lines", () => {
  const beats = ["a", "b", "c", "d"].map((board) => ({ say: `Look: ${board}`, board }));
  const state = play("next", { learn: beats }, "next", "next", "next");
  assert.deepEqual(boardLines(state), ["b", "c", "d"]);
  assert.equal(lesson(state, { learn: beats }), state);
});

test("in Hebrew it is the same lesson", () => {
  const beats: Beat[] = ourBeats();
  speak("he");
  const hebrew: Beat[] = ourBeats();
  assert.equal(ourBeats(), hebrew); // or it would start again all the time
  assert.deepEqual(hebrew.map((b) => [b.board, b.friend, b.answers?.map((a) => !a.hint)]), beats.map((b) => [b.board, b.friend, b.answers?.map((a) => !a.hint)]));
  for (const { say, answers = [] } of hebrew)
    for (const text of [say, ...answers.flatMap((a) => [a.label, a.hint ?? a.label])]) assert.match(text.replace(/\u2066[^\u2069]*\u2069/g, ""), /^[^A-Za-z+=]*[א-ת][^A-Za-z+=]*$/);
  const waits = play({ learn: hebrew }, "next", "wait");
  assert.match(waits.say, /מאיה/);
  assert.equal(waits.friend, "Maya");
  const end = play({ learn: hebrew }, "next", "hand", { answer: hebrew[1].answers![0].label }, "next", "hand", { answer: hebrew[3].answers![1].label });
  assert.deepEqual(boardLines(end), ["3x + 5 = 20", "3x = 15", "x = 5"]);
  speak("en");
});
