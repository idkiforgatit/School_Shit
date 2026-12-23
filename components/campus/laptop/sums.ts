/** Works out a sum typed as text, such as "3 + 4 × 2", or with an x in it for a graph. Its errors are written for the student. */

const PIECE = /\s*(?:(\d+\.?\d*|\.\d+)|(sin|cos|tan|sqrt|abs|pi|[-+−*×/÷^()%√πx]))/iy;
const SAME: Record<string, string> = { "*": "×", "/": "÷", "−": "-", sqrt: "√", pi: "π" };
const TURN: Record<string, (degrees: number) => number> = {
  sin: (d) => tidy(Math.sin((d * Math.PI) / 180)),
  cos: (d) => tidy(Math.cos((d * Math.PI) / 180)),
  tan: (d) => {
    if (Math.abs(d) % 180 === 90) throw new Error(`tan has no answer at ${d}°`);
    return tidy(Math.tan((d * Math.PI) / 180));
  },
};

/** cos 90 comes out as 0.00000000000000006 without this */
const tidy = (n: number) => Math.round(n * 1e15) / 1e15;

function read(sum: string, x?: number) {
  const pieces: (number | string)[] = [];
  PIECE.lastIndex = 0;
  for (let end = 0; sum.slice(end).trim(); end = PIECE.lastIndex) {
    const found = PIECE.exec(sum);
    if (!found || (x === undefined && found[2]?.toLowerCase() === "x")) throw new Error(`I can't read “${sum.slice(end).trim()[0]}”`);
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
      left = sign === "+" ? left + right : left - right;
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
        if (right === 0) throw new Error("You can't divide by zero");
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

  function single(): number {
    const piece = pieces[at++];
    if (typeof piece === "number") return piece;
    if (piece === "π") return Math.PI;
    if (piece === "x" && x !== undefined) return x;
    if (piece === "(") {
      const inside = plusMinus();
      // A bracket left open at the very end is fine
      if (!take(")") && at < pieces.length) throw new Error(`Something is missing before “${pieces[at]}”`);
      return inside;
    }
    if (piece === "√") {
      const n = single();
      if (n < 0) throw new Error("A negative number has no square root");
      return Math.sqrt(n);
    }
    if (piece === "abs") return Math.abs(single());
    if (piece !== undefined && piece in TURN) return TURN[piece](x === undefined ? single() : (single() * 180) / Math.PI);
    throw new Error(piece === undefined ? "Something is missing at the end" : `Something is missing before “${piece}”`);
  }

  const total = plusMinus();
  if (pieces[at] === ")") throw new Error("There is one “)” too many");
  if (at < pieces.length) throw new Error(`Something is missing before “${pieces[at]}”`);
  if (!Number.isFinite(total)) throw new Error("That is too big, or has no answer");
  return total;
}

/** An answer as text that `work` can read again. */
export function write(n: number): string {
  // 12 digits hides the dust in 0.1 + 0.2, but whole numbers stay exact
  const [digits, zeros] = String(Number.isSafeInteger(n) ? n : Number(n.toPrecision(12))).split("e");
  return (zeros ? `${digits}×10^${Number(zeros)}` : digits).replaceAll("-", "−");
}
