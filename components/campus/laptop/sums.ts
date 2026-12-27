/** Works out a sum typed as text, such as "3 + 4 × 2", or with an x in it for a graph. Its errors are written for the student. */

import { ltr, t } from "../say";

const PIECE = /\s*(?:(\d+\.?\d*|\.\d+)|(sin|cos|tan|sqrt|abs|pi|[-+−*×/÷^()%√πx]))/iy;
const SAME: Record<string, string> = { "*": "×", "/": "÷", "−": "-", sqrt: "√", pi: "π" };
const TURN: Record<string, (degrees: number) => number> = {
  sin: (d) => tidy(Math.sin(((d % 360) * Math.PI) / 180)),
  cos: (d) => tidy(Math.cos(((d % 360) * Math.PI) / 180)),
  tan: (d) => {
    if (Math.abs(d) % 180 === 90) throw new Error(t`tan has no answer at ${d}°`);
    return tidy(Math.tan(((d % 360) * Math.PI) / 180));
  },
};

/** cos 90 comes out as 0.00000000000000006 without this */
const tidy = (n: number) => Math.round(n * 1e15) / 1e15;
/** 0.1 + 0.2 − 0.3 is nothing, not a speck of dust next to the 0.3 it came from. */
const swept = (n: number, from: number) => (Math.abs(n) < Math.abs(from) * 1e-14 && !Number.isInteger(n) ? 0 : n);

function read(sum: string, x?: number) {
  const pieces: (number | string)[] = [];
  PIECE.lastIndex = 0;
  for (let end = 0; sum.slice(end).trim(); end = PIECE.lastIndex) {
    const found = PIECE.exec(sum);
    if (!found || (x === undefined && found[2]?.toLowerCase() === "x")) throw new Error(t`I can't read “${ltr(sum.slice(end).trim()[0])}”`);
    const sign = found[2]?.toLowerCase();
    pieces.push(found[1] ? Number(found[1]) : (SAME[sign] ?? sign));
  }
  return pieces;
}

/** With an `x`, angles are in radians, as they are on a graph. */
export function work(sum: string, x?: number): number {
  const pieces = read(sum, x);
  let at = 0;

  const take = (...signs: string[]) => {
    const piece = pieces[at];
    if (typeof piece !== "string" || !signs.includes(piece)) return undefined;
    at++;
    return piece;
  };

  // One function per step of the order of operations, from last to first
  function plusMinus(): number {
    let left = timesDivide();
    for (let sign = take("+", "-"); sign; sign = take("+", "-")) {
      // 80 − 25% takes a quarter off 80, the way a shop does
      const after = pieces[at + 2];
      const share = typeof pieces[at] === "number" && pieces[at + 1] === "%" && (after === undefined || after === "+" || after === "-" || after === ")");
      const right = timesDivide() * (share ? left : 1);
      left = swept(sign === "+" ? left + right : left - right, left);
    }
    return left;
  }

  function timesDivide(): number {
    let left = negative();
    for (;;) {
      const next = pieces[at];
      if (take("×")) left *= negative();
      else if (take("÷")) {
        const right = negative();
        if (right === 0) throw new Error(t("You can't divide by zero"));
        left /= right;
      } else if (typeof next === "string" && (next === "(" || next === "π" || next === "√" || next === "abs" || next === "x" || next in TURN)) {
        left *= power(); // 2π, 3x and 3(4 + 1)
      } else return left;
    }
  }

  function negative(): number {
    return take("-") ? -negative() : power();
  }

  function power(): number {
    const base = percent();
    return take("^") ? base ** negative() : base; // the right one first: 2^3^2 is 2^9
  }

  function percent(): number {
    let n = single();
    while (take("%")) n /= 100;
    return n;
  }

  /** What sin, cos, tan and abs are of. Without brackets it goes on to the next sign: sin 2x is sin(2x). */
  function angle(): number {
    if (pieces[at] === "(") return single();
    if (take("-")) return -angle();
    let n = power();
    while (pieces[at] === "x" || pieces[at] === "π" || pieces[at] === "(") n *= power();
    return n;
  }

  function single(): number {
    const piece = pieces[at++];
    if (typeof piece === "number") return piece;
    if (piece === "π") return Math.PI;
    if (piece === "x" && x !== undefined) return x;
    if (piece === "(") {
      const inside = plusMinus();
      // A bracket left open at the very end is fine
      if (!take(")") && at < pieces.length) throw new Error(t`Something is missing before “${ltr(pieces[at])}”`);
      return inside;
    }
    if (piece === "√") {
      const n = single();
      if (n < 0) throw new Error(t("A negative number has no square root"));
      return Math.sqrt(n);
    }
    if (piece === "abs") return Math.abs(angle());
    if (piece !== undefined && piece in TURN) return TURN[piece](x === undefined ? angle() : (angle() * 180) / Math.PI);
    throw new Error(piece === undefined ? t("Something is missing at the end") : t`Something is missing before “${ltr(piece)}”`);
  }

  const total = plusMinus();
  if (pieces[at] === ")") throw new Error(t("There is one “)” too many"));
  if (at < pieces.length) throw new Error(t`Something is missing before “${ltr(pieces[at])}”`);
  if (!Number.isFinite(total)) throw new Error(t("That is too big, or has no answer"));
  return total;
}

/** An answer on the screen, and the number it really is. */
export type Answer = { text: string; value: number };
/** Signs that carry on from the last answer. Anything else starts a new sum. */
export const CARRIES_ON = /^\s*[-+−*×/÷^%]/;

/** Works out a sum that may start with the last answer: 1 ÷ 3 = and then × 3 is 1, not 0.999999999999. */
export function carryOn(sum: string, last?: Answer): number {
  if (!last || !sum.startsWith(last.text)) return work(sum);
  const rest = sum.slice(last.text.length);
  if (!rest) return last.value;
  const [digits, zeros] = String(last.value).split("e");
  return work(CARRIES_ON.test(rest) ? `(${digits}${zeros ? `×10^${Number(zeros)}` : ""})${rest}` : sum);
}

/** An answer as text that `work` can read again. */
export function write(n: number): string {
  // 12 digits hides the dust in 0.1 + 0.2, but whole numbers stay exact
  const [digits, zeros] = String(Number.isSafeInteger(n) ? n : Number(n.toPrecision(12))).split("e");
  return (zeros ? `${digits}×10^${Number(zeros)}` : digits).replaceAll("-", "−");
}
