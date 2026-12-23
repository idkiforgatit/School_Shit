import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error Node needs the .ts extension, which tsconfig doesn't allow in imports
import { answer, dayOf, isDue, nextInLine } from "./leitner.ts";
import type { Card } from "./leitner";

const card: Card = { id: "a", front: "x + 7 = 12", back: "x = 5", box: 1, due: 0 };

test("a card you know comes back after longer and longer gaps", () => {
  let now = card;
  let day = 100;
  const gaps = [1, 2, 3, 4, 5].map(() => {
    now = answer(now, true, day);
    assert.equal(isDue(now, now.due - 1), false);
    assert.equal(isDue(now, now.due), true);
    const gap = now.due - day;
    day = now.due;
    return gap;
  });
  assert.deepEqual(gaps, [1, 3, 7, 14, 14]);
});

test("a missed card starts over and comes back in the same round", () => {
  const missed = answer({ ...card, box: 4, due: 90 }, false, 100);
  assert.equal(missed.box, 1);
  assert.equal(isDue(missed, 100), true);
  assert.deepEqual(nextInLine(["a", "b", "c"], false), ["b", "c", "a"]);
  assert.deepEqual(nextInLine(["b", "c", "a"], true), ["c", "a"]);
  assert.deepEqual(nextInLine(["a"], false), ["a"]);
});

test("cards without a front or a back are left out", () => {
  assert.equal(isDue({ ...card, back: " " }, 100), false);
});

test("the day changes at midnight where you are", () => {
  assert.equal(dayOf(new Date(2026, 5, 2, 0, 0)) - dayOf(new Date(2026, 5, 1, 23, 59)), 1);
  assert.equal(dayOf(new Date(2026, 5, 1, 0, 0)), dayOf(new Date(2026, 5, 1, 23, 59)));
});
