import assert from "node:assert/strict";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { Card } from "./leitner";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\.?\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { answer, dayOf, isDue, nextInLine } = await import("./leitner");
const { inWords } = await import("./decks");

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

test("our own cards follow the language, and what you wrote in them doesn't", () => {
  const gold = { ...card, id: "symbol-Au", front: "Au", back: "Gold" };
  const deck = { id: "symbols", name: "Chemical symbols", cards: [gold, { ...gold, id: "symbol-Ag", back: "shiny" }, { ...gold, id: "mine" }] };
  const hebrew = inWords(deck, "he");
  assert.deepEqual([hebrew.name, ...hebrew.cards.map((c) => c.back)], ["סמלים כימיים", "זהב", "shiny", "Gold"]);
  assert.deepEqual(inWords(hebrew, "en"), deck);
  assert.equal(inWords({ ...deck, id: "mine" }, "he").name, deck.name);
});

test("the day changes at midnight where you are", () => {
  assert.equal(dayOf(new Date(2026, 5, 2, 0, 0)) - dayOf(new Date(2026, 5, 1, 23, 59)), 1);
  assert.equal(dayOf(new Date(2026, 5, 1, 0, 0)), dayOf(new Date(2026, 5, 1, 23, 59)));
});
