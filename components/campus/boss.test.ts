import assert from "node:assert/strict";
// @ts-expect-error Node has it, but the installed types don't know it yet
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { Fight, Riddle } from "./boss";
import type { Kind, Said } from "./meet";

registerHooks({ resolve: (name: string, context: object, next: (name: string, context: object) => object) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { begin, clueOf, countRiddle, examOf, hearFight, LONG, READ, readRiddles, writeRiddles } = await import("./boss");
const { TOPICS } = await import("./questions");
const { speak } = await import("./say");

const riddle = (i: number): Riddle => ({ ask: `Ask ${i}`, clues: ["a", "b", "c"], options: [{ text: "yes" }, { text: "no", hint: "No." }, { text: "maybe", hint: "No." }], why: "Because." });
const RIDDLES = [0, 1, 2, 3, 4, 5].map(riddle);
const say = (kind: Kind, by: number, at: number, ...n: number[]): Said => ({ kind, of: 7, by, at, n, seq: at });
const play = (fight: Fight, ...said: Said[]): Fight => said.reduce(hearFight, fight);
const two = () => begin(7, [1, 2], RIDDLES, 0);

test("it waits until you agree, then the exam loses points", () => {
  const split = play(two(), say("vote", 1, 10, 0, 0), say("vote", 2, 20, 0, 1));
  assert.equal(split.told, undefined);
  const hit = play(split, say("vote", 2, 30, 0, 0));
  assert.deepEqual([hit.told?.right, hit.points, hit.hearts], [true, 80, 3]);
  const go = play(hit, say("vote", 1, 40, 0, -1), say("vote", 2, 50, 0, -1));
  assert.deepEqual([go.round, go.told, go.queue], [1, undefined, [1, 2, 3, 4, 5]]);
});

test("with many of you, one in six may be asleep or of another opinion", () => {
  const agree = (all: number, same: number) => play(begin(7, Array.from({ length: all }, (_, i) => i + 1), RIDDLES, 0), ...Array.from({ length: same }, (_, i) => say("vote", i + 1, 10 + i, 0, 0)));
  for (const [all, enough] of [[1, 1], [3, 3], [5, 5], [6, 5], [12, 10], [24, 20]]) assert.deepEqual([agree(all, enough - 1).told, agree(all, enough).told?.right], [undefined, true], String(all));
  const read = play(agree(24, 20), ...Array.from({ length: 20 }, (_, i) => say("vote", i + 5, 50 + i, 0, -1)));
  assert.deepEqual([read.round, read.told], [1, undefined]);
});

test("shouting makes the hit smaller", () => {
  const { points } = play(two(), say("shout", 1, 5, 0, 0), say("vote", 1, 10, 0, 0), say("vote", 2, 20, 0, 0));
  assert.equal(points, 86);
});

test("time runs out: most votes count, and a draw costs a heart", () => {
  const early = play(two(), say("vote", 1, 10, 0, 0), say("turn", 1, LONG / 2, 0));
  assert.equal(early.told, undefined);
  assert.equal(play(early, say("turn", 2, LONG, 0)).told?.right, true);
  const draw = play(two(), say("vote", 1, 10, 0, 0), say("vote", 2, 10, 0, 1), say("turn", 2, LONG, 0));
  assert.deepEqual([draw.told?.right, draw.hearts], [false, 2]);
  const back = play(draw, say("turn", 1, LONG + READ, 0), say("turn", 2, LONG + READ + 5, 0)); // both noticed, it counts once
  assert.deepEqual([back.round, back.queue.at(-1)], [1, 0]);
});

test("it ends when the points or the hearts are gone", () => {
  let fight = two();
  for (let i = 0; i < 5; i++) fight = play(fight, say("vote", 1, i, i, 0), say("vote", 2, i, i, 0), say("vote", 1, i, i, -1), say("vote", 2, i, i, -1));
  assert.deepEqual([fight.over, fight.points, fight.round], ["won", 0, 4]);
  let lost = two();
  for (let i = 0; i < 3; i++) lost = play(lost, say("vote", 1, i, i, 1), say("vote", 2, i, i, 1), say("vote", 1, i, i, -1), say("vote", 2, i, i, -1));
  assert.equal(lost.over, "lost");
});

test("who leaves isn't waited for, and strangers don't count", () => {
  const waits = play(two(), say("vote", 1, 10, 0, 0), say("vote", 9, 12, 0, 1), say("shout", 9, 12, 0, 1));
  assert.deepEqual([waits.votes, waits.shouts], [{ 1: 0 }, []]);
  assert.equal(play(waits, say("no", 1, 20, 2)).told?.right, true);
  assert.equal(play(two(), say("no", 1, 5), say("no", 2, 6)).over, "lost");
  assert.equal(play(waits, { ...say("gone", 2, 20), of: undefined }).told?.right, true, "also when they left the room");
});

test("everybody holds a clue, and another one each time", () => {
  const five = begin(7, [1, 2, 3, 4, 5], RIDDLES, 0);
  assert.deepEqual([1, 2, 3, 4, 5].map((id) => clueOf(five, id)), [0, 1, 2, 0, 1]);
  assert.equal(clueOf({ ...five, round: 1 }, 1), 1);
});

test("counting works for every topic, and gets through the wire", () => {
  for (const topic of TOPICS)
    for (let i = 0; i < 40; i++) {
      const made = countRiddle(() => topic.make(3));
      assert.equal(made.options.filter((o: { hint?: string }) => o.hint === undefined).length, 1, topic.id);
      assert.equal(new Set(made.options.map((o: { text: string }) => o.text)).size, 3);
    }
  const exam = examOf(RIDDLES, () => TOPICS[8].make(1));
  assert.equal(exam.length, 10); // however many riddles there are
  assert.deepEqual([0, 1, 12].map((n) => examOf(Array.from({ length: n }, (_, i) => RIDDLES[i % 6]), () => TOPICS[8].make(1)).length), [10, 10, 10]);
  assert.deepEqual(readRiddles(writeRiddles(exam)), exam);
  assert.ok(writeRiddles(exam, 700).length <= 700);
  for (const bad of ["", "[]", "{}", '[["a",["b"],[],"c"]]', writeRiddles([{ ...RIDDLES[0], options: [{ text: "a" }, { text: "b" }, { text: "c", hint: "x" }] }])]) assert.equal(readRiddles(bad), undefined);
});

test("in Hebrew everything around the question is Hebrew, whatever that is in", () => {
  const sum = (i: number) => ({ id: `${i}`, ask: `−${i} + 1`, options: [{ text: `−${i - 1}` }, { text: "9", hint: "No." }, { text: "8", hint: "No." }], why: "" });
  const count = (from: typeof sum, luck = 0.9) => {
    let i = 2;
    return countRiddle(() => from(i++), () => luck);
  };
  const words = (i: number) => ({ ...sum(i), ask: `כמה זה ${i}?` });
  assert.match(count(sum).why, /^\u2068−2 \+ 1\u2069: \u2068−1\u2069, not \u2068[89]\u2069\.\n/);
  assert.match(count(words).ask, /^כמה מהרמזים/); // the material is
  speak("he");
  const [plain, asked] = [count(sum), count(words)];
  for (const text of [plain.ask, count(sum, 0).why, ...plain.options.flatMap((o) => o.hint ?? [])]) assert.match(text, /^[^A-Za-z]*[א-ת][^A-Za-z]*$/);
  assert.match(plain.why, /^\u2068−2 \+ 1\u2069: \u2068−1\u2069, לא \u2068[89]\u2069\.\n/);
  assert.match(plain.clues[0], /^−2 \+ 1\n\u2068/); // the answer stands on the same side as its question
  assert.match(asked.clues[0], /^כמה זה 2\?\n\u200f\u2068/);
  for (const topic of TOPICS)
    for (let i = 0; i < 40; i++) {
      const exam = [countRiddle(() => topic.make(3))];
      assert.equal(exam[0].options.filter((o: { hint?: string }) => o.hint === undefined).length, 1, topic.id);
      assert.deepEqual(readRiddles(writeRiddles(exam)), exam);
    }
  speak("en");
});
