import assert from "node:assert/strict";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import { test } from "node:test";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\.?\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { carryOn, work, write } = await import("./sums");

const sums = (pairs: Record<string, string>) => {
  for (const [sum, answer] of Object.entries(pairs)) assert.equal(write(work(sum)), answer, sum);
};

test("order of operations", () =>
  sums({
    "3 + 4 × 2": "11", "(3 + 4) × 2": "14", "10 − 4 − 3": "3", "24 ÷ 4 ÷ 2": "3", "2 + 3 * 4 / 6 - 1": "3",
    "2^3^2": "512", "-2^2": "−4", "(−2)^2": "4", "2^-1": "0.5", "2 × 3^2": "18", "5 − −3": "8",
  }));

test("roots, π, brackets and times without a sign", () =>
  sums({ "√16 + 9": "13", "√(16 + 9)": "5", "2√9": "6", "3(4 + 1)": "15", "(1+2)(3+4)": "21", "2π": "6.28318530718", "2(3 + 4": "14" }));

test("degrees", () =>
  sums({ "sin(30)": "0.5", "cos 60": "0.5", "cos(90)": "0", "tan 45": "1", "sin(180)": "0", "2sin(30)": "1", "SIN(90)": "1", "cos(−60)": "0.5" }));

test("the words people type on a keyboard", () =>
  sums({ "sqrt(16)": "4", "2 sqrt 9": "6", "abs(3 − 10)": "7", "2abs(−2)^2": "8", "sin(pi) × 0": "0", "2pi ÷ pi": "2" }));

test("percentages", () =>
  sums({ "50%": "0.5", "20% × 80": "16", "80 − 25%": "60", "200 + 10%": "220", "100 + 10% × 50": "105", "(80 − 25%) × 2": "120" }));

test("answers are written cleanly and can be used again", () => {
  sums({ "0.1 + 0.2": "0.3", "1 ÷ 3": "0.333333333333", "2^50": "1125899906842624", "0 × −5": "0", ".5 + 1.": "1.5" });
  assert.equal(write(work("10^30")), "1×10^30");
  assert.equal(work(write(work("2.5 × 10^30"))), 2.5e30);
  assert.equal(work(write(work("−1 ÷ 10^9"))), -1e-9);
});

test("x, for graphs", () => {
  assert.equal(work("2x^2 − 3x + 1", 3), 10);
  assert.equal(work("(x + 1)(x − 1)", 4), 15);
  assert.equal(work("−x^2", 3), -9);
  assert.equal(work("sin(x)", Math.PI / 2), 1);
  assert.throws(() => work("1 ÷ x", 0), /divide by zero/);
});

test("sin and the others go on to the next sign", () => {
  sums({ "sin 30 × 2": "1", "sin −30": "−0.5", "sin(30)^2": "0.25", "sin 900": "0", "cos 60 + 1": "1.5", "sin 2(10 + 5)": "0.5", "1 − 0.9 − 0.1": "0" });
  assert.equal(work("sin 2x", Math.PI / 4), 1);
  assert.equal(work("cos 2π", 0), 1);
  assert.equal(work("sin -x", Math.PI / 2), -1);
});

test("a sum can carry on from the last answer", () => {
  const then = (first: string, more: (text: string) => string) => {
    const value = work(first);
    const text = write(value);
    return write(carryOn(more(text), { text, value }));
  };
  assert.equal(then("1 ÷ 3", (a) => `${a}×3`), "1");
  assert.equal(then("√2", (a) => `${a}^2`), "2");
  assert.equal(then("3 − 7", (a) => `${a}^2`), "16"); // the calculator writes it as (−4)^2
  assert.equal(then("10^30", (a) => `${a}^2`), "1×10^60");
  assert.equal(then("1 + 2", (a) => `${a}4`), "34");
  assert.equal(then("1 ÷ 3", (a) => a), "0.333333333333");
});

test("mistakes get a plain answer", () => {
  const wrong: Record<string, RegExp> = {
    "": /at the end/, "3 +": /at the end/, "× 3": /before “×”/, "2 3": /before “3”/, "(2 3)": /before “3”/, "2)": /too many/, "()": /before “\)”/,
    "3x + 5": /can't read “x”/, "1,5": /can't read “,”/, "5 ÷ 0": /divide by zero/, "1 ÷ cos(90)": /divide by zero/, "tan(90)": /no answer at 90/,
    "1 ÷ (0.1 + 0.2 − 0.3)": /divide by zero/, "√(−4)": /square root/, "(−8)^0.5": /no answer/, "9^999": /too big/, "constructor": /can't read “c”/,
  };
  for (const [sum, message] of Object.entries(wrong)) assert.throws(() => work(sum), message, sum);
});
