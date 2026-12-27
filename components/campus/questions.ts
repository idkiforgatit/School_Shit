import { BODY, CAPITALS, type Fact, UNITS, WORDS, YEARS } from "./facts";
import * as hebrew from "./he/facts";
import { type Lang, later, ltr, spoken, t } from "./say";

// What the games ask, in the language of the moment it is made. Every wrong answer is a mistake people really make, and says what went wrong.

/** An option without a hint is the right one. */
export type Option = { text: string; hint?: string };
export type Question = {
  id: string;
  ask: string;
  options: Option[];
  /** The way to the answer, in one line. */
  why: string;
  /** You got it wrong in an earlier game or lesson: knowing it now is worth more. */
  before?: true;
};
/** `make` invents one at a level from 1 to 5. The `name` of ours is in the language of now, so read it when you show it. */
export type Topic = { id: string; readonly name: string; make: (level: number) => Question };

/** Whether it reads from right to left: by its first letter that isn't in marks, as browsers do it. For drawing on a canvas, which doesn't know by itself. */
export const isHebrew = (text: string) => /^[^A-Za-z]*[\u0590-\u08ff]/.test(text.replace(/[\u2066-\u2068][^\u2069]*\u2069/g, ""));

/** Inside another line, whatever language that is in, this keeps the direction of its own first letter. */
export const own = (text: string) => `\u2068${text}\u2069`;

/** Sums run from left to right in Hebrew too: without this "12 - 5" turns into "5 - 12". Not the dash of a word, or the full stop after it. */
const PART = "(?:\\?(?=\\s*[=+−·×÷])|\\([^()\\u0590-\\u08ff]*\\)|[^()\\u0590-\\u08ff,;?!.:\\s\"“”]|[.:,](?=\\d))";
const SUMS = new RegExp(`(?<![\\u0590-\\u05bd\\u05bf-\\u08ff])(?![-–—]\\s|['’*])${PART}(?:\\s*${PART})*(?<=[\\w)²³\\u2070-\\u209c°%π])`, "g");
/** One that is split over two lines is hard to read as well. A long one may go on below, from an "=" on. */
const whole = (sum: string) => sum.replace(sum.length > 24 ? / (?!=)/g : / /g, "\u00a0");
export const keepSums = (text: string) => (/[\u0590-\u08ff]/.test(text) ? text.replace(SUMS, (sum) => `\u2066${whole(sum)}\u2069`) : text);

export const any = (from: number, to: number) => from + Math.floor(Math.random() * (to - from + 1));
export const one = <V>(all: V[]) => all[any(0, all.length - 1)];
export function shuffled<V>(all: V[]) {
  const list = [...all];
  for (let i = list.length - 1; i > 0; i--) {
    const j = any(0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export const n = (value: number) => String(value).replace("-", "−");
/** "+ 5" or "− 5" */
export const plus = (value: number) => (value < 0 ? `− ${-value}` : `+ ${value}`);

export type Slip = [value: number, hint: string];

/** Whether it is about an x to find, and not only a word with that letter. */
export const findsX = (ask: string) => /(^|[\d(\s])x\b/.test(ask);

/** Four to choose from: the right one, and the first three slips that say something else. The games take three of them. */
export function four(ask: string, right: string, slips: [text: string, hint: string][], why: string): Question {
  const options: Option[] = [{ text: right }];
  for (const [text, hint] of slips) if (options.length < 4 && !options.some((o) => o.text === text)) options.push({ text, hint });
  return { id: ask, ask, options: shuffled(options), why };
}

/** Only `many` to choose from: the right one, and the first of the others as they stand. */
export function few<Q extends Question>(question: Q, many: number): Q {
  let left = many - 1;
  return { ...question, options: question.options.filter((o) => o.hint === undefined || left-- > 0) };
}

/** Four whole numbers to choose from: the right one, then the likeliest slips, then near misses. */
export function numbers(ask: string, right: number, slips: Slip[], why: string, unit = ""): Question {
  // A hint never gives the answer away, or guessing would pay
  const near = shuffled([1, -1, 2, -2, 10]).map((d): Slip => [right + d, findsX(ask) ? t`Not quite. Put ${ltr(n(right + d))} in for x and check.` : t("Not quite. Work it out once more.")]);
  const whole = [...shuffled(slips), ...near].filter(([value]) => Number.isInteger(value));
  return four(ask, n(right) + unit, whole.map(([value, hint]) => [n(value) + unit, hint]), why);
}

export const equations: ((x: number) => Question)[][] = [
  [
    (x) => {
      const a = any(3, 19);
      return numbers(`x + ${a} = ${n(x + a)}`, x, [
        [x + a + a, t`You added ${a}. To undo ${ltr(`+ ${a}`)}, take ${a} away.`],
        [-x, t("Right numbers, wrong way round. Start from the number after the equals sign.")],
      ], `${n(x + a)} − ${a} = ${n(x)}`);
    },
    (x) => {
      const a = any(3, 15);
      return numbers(`x − ${a} = ${n(x - a)}`, x, [
        [x - a - a, t`You took ${a} away again. To undo ${ltr(`− ${a}`)}, add ${a}.`],
      ], `${n(x - a)} + ${a} = ${n(x)}`);
    },
  ],
  [
    (x) => {
      const a = any(2, 9);
      return numbers(`${a}x = ${n(a * x)}`, x, [
        [a * x - a, t`${ltr(`${a}x`)} means ${a} times x, so divide by ${a} instead of taking it away.`],
        [a * a * x, t`You multiplied. To undo times ${a}, divide by ${a}.`],
      ], `${n(a * x)} ÷ ${a} = ${n(x)}`);
    },
    (q) => {
      const a = any(2, 6);
      return numbers(`x ÷ ${a} = ${n(q)}`, a * q, [
        [q + a, t`x is divided by ${a}. Undo that with times ${a}, not plus ${a}.`],
        [q / a, t`You divided again. To undo ÷ ${a}, multiply by ${a}.`],
      ], `${n(q)} × ${a} = ${n(a * q)}`);
    },
  ],
  [
    (x) => {
      const [a, b] = [any(2, 7), one([1, -1]) * any(1, 12)];
      const c = a * x + b;
      const undo = b > 0 ? t`take ${b} from both sides` : t`add ${-b} to both sides`;
      return numbers(`${a}x ${plus(b)} = ${n(c)}`, x, [
        [c - b, t`That is ${ltr(`${a}x`)}. One more step: divide by ${a}.`],
        [(c + b) / a, t`To undo ${ltr(plus(b))}, ${undo} first.`],
        [c / a, t`Don't lose the ${ltr(plus(b))}: ${undo} first.`],
      ], t`${ltr(`${a}x = ${n(c - b)}`)}, so ${ltr(`x = ${n(x)}`)}`);
    },
  ],
  [
    (x) => {
      const [a, b] = [any(2, 6), one([1, -1]) * any(1, 9)];
      const c = a * (x + b);
      return numbers(`${a}(x ${plus(b)}) = ${n(c)}`, x, [
        [x + b, t`That is ${ltr(`x ${plus(b)}`)}. One more step.`],
        [(c - b) / a, t`The ${a} also multiplies the ${Math.abs(b)}. Divide both sides by ${a} first.`],
      ], t`${ltr(`x ${plus(b)} = ${n(x + b)}`)}, so ${ltr(`x = ${n(x)}`)}`);
    },
  ],
  [
    (x) => {
      const [c, more] = [any(2, 4), any(2, 5)];
      const [a, b] = [c + more, one([1, -1]) * any(1, 9)];
      const d = a * x + b - c * x;
      return numbers(`${a}x ${plus(b)} = ${c}x ${plus(d)}`, x, [
        [d - b, t`That is ${ltr(`${more}x`)}. One more step: divide by ${more}.`],
        [(d - b) / (a + c), t`Take ${ltr(`${c}x`)} from both sides, so ${ltr(`${a}x`)} becomes ${ltr(`${more}x`)}, not ${ltr(`${a + c}x`)}.`],
        [(d + b) / more, t`Look at the sign: undo ${ltr(plus(b))} on both sides.`],
      ], t`${ltr(`${more}x = ${n(d - b)}`)}, so ${ltr(`x = ${n(x)}`)}`);
    },
  ],
];

const percents: [percent: number, parts: number, how: (whole: number, right: number) => string][] = [
  [10, 10, (w, right) => `${w} ÷ 10 = ${right}`],
  [50, 2, (w, right) => t`half of ${w} = ${right}`],
  [25, 4, (w, right) => t`a quarter of ${w} = ${right}`],
  [20, 10, (w, right) => t`10% is ${w / 10}, twice that = ${right}`],
  [5, 20, (w, right) => t`10% is ${w / 10}, half of that = ${right}`],
  [75, 4, (w, right) => t`a quarter is ${w / 4}, three times that = ${right}`],
  [30, 10, (w, right) => t`10% is ${w / 10}, three times that = ${right}`],
  [15, 20, (w, right) => t`10% is ${w / 10} and 5% is ${w / 20} = ${right}`],
];

export const shared = (a: number, b: number): number => (b ? shared(b, a % b) : a);
/** 6 and 8 give "3/4", 6 and 3 give "2". */
export function part(top: number, bottom: number) {
  const by = shared(top, bottom);
  return bottom === by ? `${top / by}` : `${top / by}/${bottom / by}`;
}
/** A fraction smaller than one that can't be made simpler, with a bottom from `low` to `high`. */
function proper(low: number, high: number): [number, number] {
  const bottom = any(low, high);
  return [one(Array.from({ length: bottom - 1 }, (_, i) => i + 1).filter((top) => shared(top, bottom) === 1)), bottom];
}

export const fractions: (() => Question)[][] = [
  [
    () => {
      const [[a, b], k] = [proper(3, 9), any(2, 6)];
      return four(t`${ltr(`${a * k}/${b * k}`)}, as simple as it goes`, `${a}/${b}`, [
        [`${a}/${b * k}`, t`You only divided the top by ${k}. Do the same to the bottom.`],
        [`${a * k}/${b}`, t`You only divided the bottom by ${k}. Do the same to the top.`],
        [`${b}/${a}`, t("You turned it over.")],
      ], t`Divide both by ${k}: ${ltr(`${a}/${b}`)}`);
    },
  ],
  [
    () => {
      const d = any(5, 12);
      const [a, c] = shuffled(Array.from({ length: d - 1 }, (_, i) => i + 1)).slice(0, 2);
      const sum = part(a + c, d);
      return four(`${a}/${d} + ${c}/${d}`, sum, [
        [`${a + c}/${2 * d}`, t`The bottom says how big the pieces are, and that stays ${d}. Only add the tops.`],
        [part(Math.abs(a - c), d), t("That is taking away.")],
        [part(a + c + 1, d), t("One piece too many.")],
        [part(a + c + 2, d), t("Too many pieces. Count the tops once more.")],
      ], t`${ltr(`${a} + ${c} = ${a + c}`)} pieces of ${ltr(`1/${d}`)}: ${ltr(sum)}`);
    },
  ],
  [
    () => {
      const [a, b] = one([[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [5, 6], [3, 8], [5, 8]]);
      const share = any(2, 12);
      return numbers(t`${ltr(`${a}/${b}`)} of ${b * share}`, a * share, [
        [share, t`That is ${ltr(`1/${b}`)} of it. You need ${a} of those.`],
        [b * share - a * share, t("That is what is left over when you take it away.")],
      ], t`${ltr(`1/${b}`)} is ${share}, times ${a} is ${a * share}`);
    },
  ],
  [
    () => {
      const [b, d] = one([[2, 3], [2, 5], [3, 4], [3, 5], [4, 5], [2, 7], [3, 7], [5, 6]]);
      const [a, c] = [one([1, b - 1]), one([1, d - 1])];
      const sum = part(a * d + c * b, b * d);
      return four(`${a}/${b} + ${c}/${d}`, sum, [
        [`${a + c}/${b + d}`, t("You can't add the bottoms. First give both the same bottom.")],
        [`${a + c}/${b * d}`, t`${b * d} is a good bottom for both, but then the tops have to grow as well.`],
        [part(a * c, b * d), t("That is times.")],
        [part(a * d + c * b + 1, b * d), t("Nearly. Work the tops out once more.")],
      ], `${a * d}/${b * d} + ${c * b}/${b * d} = ${sum}`);
    },
  ],
  [
    () => {
      let [[a, b], [c, d]] = [proper(2, 7), proper(3, 7)];
      while (a * d === b * c) [[a, b], [c, d]] = [proper(2, 7), proper(3, 7)];
      if (Math.random() < 0.5)
        return four(`${a}/${b} × ${c}/${d}`, part(a * c, b * d), [
          [part(a * d, b * c), t("You turned the second one over. That is for dividing.")],
          [part(b * c, a * d), t("Nothing gets turned over in times: top times top, bottom times bottom.")],
          [part(a + c, b + d), t("That is adding, not times.")],
          [part(a * c + 1, b * d), t("Nearly. Work the tops out once more.")],
        ], t`${ltr(`${a} × ${c}`)} over ${ltr(`${b} × ${d}`)} is ${ltr(part(a * c, b * d))}`);
      return four(`${a}/${b} ÷ ${c}/${d}`, part(a * d, b * c), [
        [part(a * c, b * d), t("That is times. To divide, turn the second one over first.")],
        [part(b * c, a * d), t("You turned the first one over. It has to be the second one.")],
        [part(a * d + 1, b * c), t("Nearly. Work the tops out once more.")],
        [part(a * d, b * c + 1), t("Nearly. Work the bottoms out once more.")],
      ], `${a}/${b} × ${d}/${c} = ${part(a * d, b * c)}`);
    },
  ],
];

export const negatives: (() => Question)[][] = [
  [
    () => {
      const [a, b] = shuffled([2, 3, 4, 5, 6, 7, 8, 9, 11, 12]);
      return numbers(`−${a} + ${b}`, b - a, [
        [a - b, t`Right size, wrong sign. You start ${a} below zero and go up ${b}.`],
        [-a - b, t`You went further down. Plus goes up from ${ltr(`−${a}`)}.`],
      ], t`From ${ltr(`−${a}`)} up ${b} is ${ltr(n(b - a))}`);
    },
  ],
  [
    () => {
      const [a, b] = [any(2, 12), any(2, 9)];
      return numbers(`−${a} − ${b}`, -a - b, [
        [a + b, t("You start below zero and go down, so it stays below zero.")],
        [b - a, t`You went up. Minus goes further down from ${ltr(`−${a}`)}.`],
      ], t`From ${ltr(`−${a}`)} down ${b} is ${ltr(`−${a + b}`)}`);
    },
    () => {
      const a = any(2, 9);
      const b = a + any(1, 9);
      return numbers(`${a} − ${b}`, a - b, [
        [b - a, t`That is ${ltr(`${b} − ${a}`)}. The other way round you end up below zero.`],
        [a + b, t("That is adding.")],
      ], t`${a} down to 0, and ${b - a} more: ${ltr(n(a - b))}`);
    },
  ],
  [
    () => {
      const [a, b] = [one([1, -1]) * any(2, 12), any(2, 9)];
      return numbers(`${n(a)} − (−${b})`, a + b, [
        [a - b, t`Taking away a minus is adding: ${ltr(`${n(a)} + ${b}`)}.`],
        [-a - b, t`The ${ltr(n(a))} keeps its sign. Only ${ltr(`− (−${b})`)} turns into ${ltr(`+ ${b}`)}.`],
      ], `${n(a)} + ${b} = ${n(a + b)}`);
    },
  ],
  [
    () => {
      const [a, b, both] = [any(2, 9), any(3, 9), Math.random() < 0.5];
      return numbers(`−${a} × ${both ? `(−${b})` : b}`, both ? a * b : -a * b, [
        [both ? -a * b : a * b, both ? t("Minus times minus is plus.") : t("One minus sign, so it ends up below zero.")],
        [both ? -a - b : b - a, t("That is adding, not times.")],
      ], both ? t`Minus times minus is plus: ${a * b}` : t`${ltr(`${a} × ${b}`)} with one minus: ${ltr(`−${a * b}`)}`);
    },
    () => {
      const [a, q, both] = [any(2, 9), any(2, 9), Math.random() < 0.5];
      return numbers(`−${a * q} ÷ ${both ? `(−${a})` : a}`, both ? q : -q, [
        [both ? -q : q, both ? t("Minus divided by minus is plus.") : t("One minus sign, so it ends up below zero.")],
      ], both ? t`Minus divided by minus is plus: ${q}` : t`${ltr(`${a * q} ÷ ${a}`)} with one minus: ${ltr(`−${q}`)}`);
    },
  ],
  [
    () => {
      const a = any(3, 12);
      return numbers(`(−${a})²`, a * a, [
        [-a * a, t`The brackets keep the minus in: ${ltr(`−${a} × −${a}`)}, and minus times minus is plus.`],
        [-2 * a, t("Squared is times itself, not times 2.")],
      ], `−${a} × −${a} = ${a * a}`);
    },
    () => {
      const [a, b, c] = [any(2, 6), any(2, 6), any(2, 9)];
      return numbers(`${c} − ${a} × (−${b})`, c + a * b, [
        [c - a * b, t`Minus times minus is plus, so you add ${a * b}.`],
        [-(c - a) * b, t`Times goes first: ${ltr(`${a} × (−${b})`)}, and then ${c} minus that.`],
      ], `${c} − (−${a * b}) = ${c + a * b}`);
    },
  ],
];

const SMALL = "⁰¹²³⁴⁵⁶⁷⁸⁹";
export const up = (value: number) => (value < 0 ? "⁻" : "") + [...String(Math.abs(value))].map((d) => SMALL[Number(d)]).join("");

export const powers: (() => Question)[][] = [
  [
    () => {
      const a = any(3, 12);
      return numbers(`${a}²`, a * a, [[2 * a, t`Squared is ${ltr(`${a} × ${a}`)}, not ${ltr(`${a} × 2`)}.`], [a * a + a, t`One ${a} too many.`]], `${a} × ${a} = ${a * a}`);
    },
  ],
  [
    () => {
      const a = any(4, 13);
      return numbers(`√${a * a}`, a, [[(a * a) / 2, t("That is half. A root asks: what times itself is this?")], [a * 2, t("Twice too much.")]], `${a} × ${a} = ${a * a}`);
    },
  ],
  [
    () => {
      const [a, b] = one([[2, 3], [2, 4], [2, 5], [2, 6], [3, 3], [3, 4], [4, 3], [5, 3], [10, 3]]);
      return numbers(`${a}${up(b)}`, a ** b, [
        [a * b, t`That is ${ltr(`${a} × ${b}`)}. ${ltr(`${a}${up(b)}`)} is ${a} times itself: ${ltr(Array(b).fill(a).join(" × "))}.`],
        [a ** (b - 1), t`One ${a} short.`],
      ], `${Array(b).fill(a).join(" × ")} = ${a ** b}`);
    },
  ],
  [
    () => {
      const [a, p] = [any(2, 9), any(3, 6)];
      const q = any(2, p - 1);
      if (Math.random() < 0.5)
        return four(`${a}${up(p)} × ${a}${up(q)}`, `${a}${up(p + q)}`, [
          [`${a}${up(p * q)}`, t`Add the small numbers, don't multiply them: ${ltr(`${p} + ${q}`)}.`],
          [`${a * a}${up(p + q)}`, t`The big number stays ${a}.`],
          [`${a}${up(p - q)}`, t("Taking away is for dividing.")],
        ], t`${ltr(`${p} + ${q} = ${p + q}`)}, so ${ltr(`${a}${up(p + q)}`)}`);
      return four(`${a}${up(p)} ÷ ${a}${up(q)}`, `${a}${up(p - q)}`, [
        [`${a}${up(p + q)}`, t`That is for times. To divide, take away: ${ltr(`${p} − ${q}`)}.`],
        [`1${up(p - q)}`, t`The big number stays ${a}.`],
        [`${a}${up(p * q)}`, t`Not times. To divide, take away: ${ltr(`${p} − ${q}`)}.`],
      ], t`${ltr(`${p} − ${q} = ${p - q}`)}, so ${ltr(`${a}${up(p - q)}`)}`);
    },
  ],
  [
    () => {
      const [a, p, q] = [any(3, 9), any(3, 5), any(2, 4)]; // not 2: (2³)² is also 4³
      return four(`(${a}${up(p)})${up(q)}`, `${a}${up(p * q)}`, [
        [`${a}${up(p + q)}`, t`It is ${ltr(`${a}${up(p)}`)}, ${q} times over: multiply the small numbers.`],
        [`${a * q}${up(p)}`, t`The big number stays ${a}.`],
        [`${a}${up(p * q - p)}`, t`One group too few: ${ltr(`${a}${up(p)}`)} is there ${q} times.`],
        [`${a}${up(p * q + p)}`, t`One group too many: ${ltr(`${a}${up(p)}`)} is there ${q} times.`],
      ], t`${ltr(`${p} × ${q} = ${p * q}`)}, so ${ltr(`${a}${up(p * q)}`)}`);
    },
    () => {
      const a = any(2, 9);
      return four(`${a}⁰`, "1", [["0", t`Each step down divides by ${a}: ${ltr(`${a}²`)} is ${a * a}, ${ltr(`${a}¹`)} is ${a}, and ${ltr(`${a}⁰`)} is …`], [`${a}`, t`That is ${ltr(`${a}¹`)}.`], [`1/${a}`, t`That is ${ltr(`${a}⁻¹`)}, one step too far down.`]], `${a} ÷ ${a} = 1`);
    },
    () => {
      const [a, p] = one([[2, 3], [2, 4], [3, 2], [4, 2], [5, 2], [10, 2]]);
      return four(`${a}⁻${up(p)}`, `1/${a ** p}`, [
        [`−${a ** p}`, t("The small minus doesn't make it negative. It means 1 divided by it.")],
        [`1/${a * p}`, t`${ltr(`${a}${up(p)}`)} is ${a} times itself, not ${ltr(`${a} × ${p}`)}.`],
        [`−${a * p}`, t("The small minus doesn't make it negative. It means 1 divided by it.")],
      ], `1 ÷ ${a}${up(p)} = 1/${a ** p}`);
    },
  ],
];

const SHAPES: [name: string, sides: number][] = [[later("a quadrilateral"), 4], [later("a pentagon"), 5], [later("a hexagon"), 6], [later("an octagon"), 8], [later("a decagon"), 10]];

export const angles: (() => Question)[][] = [
  [
    () => {
      const a = any(3, 15) * 10 + one([0, 5]);
      return numbers(t`Two angles on a straight line. One is ${a}°, the other?`, 180 - a, [
        [360 - a, t("That is for all the way round. A straight line is 180°.")],
        [a, t("They are only the same if both are 90°. Together they are 180°.")],
      ], `180 − ${a} = ${180 - a}°`, "°");
    },
  ],
  [
    () => {
      const [a, b] = [any(3, 9) * 10, any(3, 8) * 10];
      return numbers(t`A triangle has ${a}° and ${b}°. The third angle?`, 180 - a - b, [
        [a + b, t("That is those two together. All three make 180°.")],
        [360 - a - b, t("That is for four sides. In a triangle they make 180°.")],
      ], `180 − ${a} − ${b} = ${180 - a - b}°`, "°");
    },
  ],
  [
    () => {
      const a = one([20, 30, 40, 50, 70, 80, 100, 120]);
      return numbers(t`Two sides are equal, with ${a}° between them. Each of the other angles?`, (180 - a) / 2, [
        [180 - a, t("That is the two of them together. Share it.")],
        [a, t("The two others are equal to each other, not to this one.")],
      ], `(180 − ${a}) ÷ 2 = ${(180 - a) / 2}°`, "°");
    },
  ],
  [
    () => {
      const [name, s] = one(SHAPES);
      return numbers(t`All the angles in ${t(name)} together?`, (s - 2) * 180, [
        [s * 180, t`It has ${s} sides, but you can cut it into only ${s - 2} triangles.`],
        [(s - 1) * 180, t("Cut it into triangles from one corner, and count them again.")],
      ], t`${s - 2} triangles × 180° = ${(s - 2) * 180}°`, "°");
    },
  ],
  [
    () => {
      const [name, s] = one(SHAPES.slice(1));
      return numbers(t`All sides and angles of ${t(name)} are equal. One angle?`, ((s - 2) * 180) / s, [
        [360 / s, t("That is how far you turn at each corner, not the angle inside.")],
        [(s - 2) * 180, t`That is all of them. Divide by ${s}.`],
      ], `${(s - 2) * 180} ÷ ${s} = ${((s - 2) * 180) / s}°`, "°");
    },
  ],
];

/** Mostly at your level, sometimes an easier kind, so that you have to look which it is. */
const kind = <V>(kinds: V[][], level: number) => one(kinds[(Math.random() < 0.65 ? level : any(1, level)) - 1]);

/** Your own cards work when their answers are short enough to read on a balloon. */
type Pair = { id: string; front: string; back: string };
const firstLine = (text: string) => text.trim().split("\n")[0].trim();

export function cardTopic(id: string, name: string, cards: Pair[]): Topic | undefined {
  const pairs = cards.map((c) => ({ id: c.id, front: c.front.trim().replace(/([.?!:])?\s*\n\s*/g, (_, end = ".") => `${end} `), back: firstLine(c.back), full: c.back.trim().replaceAll("\n", ". ").slice(0, 400) }))
    .filter((c) => c.front && c.back && c.front.length <= 90 && c.back.length <= 26);
  // Only cards that two others can stand beside, with two other answers
  const asked = pairs.filter((c) => new Set(pairs.filter((o) => o.front !== c.front && o.back !== c.back).map((o) => o.back)).size > 1);
  if (asked.length < 3) return;
  let line: typeof pairs = [];
  return {
    id,
    name,
    make() {
      if (!line.length) line = shuffled(asked);
      const card = line.pop()!;
      const others = shuffled(pairs).filter((c, i, all) => c.back !== card.back && c.front !== card.front && all.findIndex((o) => o.back === c.back) === i);
      const wrong = others.slice(0, 3).map((c) => ({ text: c.back, hint: t`“${own(c.back)}” is the answer to “${own(c.front)}”` }));
      return { id: card.id, ask: card.front, options: shuffled<Option>([{ text: card.back }, ...wrong]), why: card.full };
    },
  };
}

/** The same facts in both languages. */
function facts(id: string, name: string, ...lists: [english: Fact[], hebrew: Fact[]]): Topic {
  const [en, he] = lists.map((all) => cardTopic(id, name, all.map(([front, back]) => ({ id: front, front, back })))!);
  return { id: `facts:${id}`, get name() { return t(name); }, make: (level) => (spoken() === "he" ? he : en).make(level) };
}

export const TOPICS: Topic[] = [
  {
    id: "maths:equations",
    get name() { return t("Equations"); },
    make(level) {
      const x = level > 3 && Math.random() < 0.4 ? -any(1, 9) : any(2, 12);
      return kind(equations, level)(x);
    },
  },
  {
    id: "maths:percentages",
    get name() { return t("Percentages"); },
    make(level) {
      const [percent, parts, how] = one(percents.slice(0, 2 + level + (level > 4 ? 1 : 0)));
      const whole = any(2, 6 + level * 2) * 20 * (parts === 4 ? 1 : 2);
      const right = (whole * percent) / 100;
      return numbers(t`${percent}% of ${whole}`, right, [
        [whole / percent, t`That is ${ltr(`${whole} ÷ ${percent}`)}. ${percent}% means ${percent} of every 100.`],
        [whole - right, t("That is what is left over when you take it away.")],
        [percent, t("The percentage is not the amount yet.")],
        [right * 10, t("Ten times too much. 10% is one tenth.")],
      ], how(whole, right));
    },
  },
  { id: "maths:fractions", get name() { return t("Fractions"); }, make: (level) => kind(fractions, level)() },
  { id: "maths:negatives", get name() { return t("Below zero"); }, make: (level) => kind(negatives, level)() },
  { id: "maths:powers", get name() { return t("Powers"); }, make: (level) => kind(powers, level)() },
  { id: "maths:angles", get name() { return t("Angles"); }, make: (level) => kind(angles, level)() },
  facts("body", later("Body"), BODY, hebrew.BODY),
  facts("units", later("Units"), UNITS, hebrew.UNITS),
  facts("capitals", later("Capitals"), CAPITALS, hebrew.CAPITALS),
  facts("years", later("Years"), YEARS, hebrew.YEARS),
  facts("words", later("Words"), WORDS, hebrew.WORDS),
];

/** What the room of a subject asks: a bit of everything in it, or one of its `parts`. */
export type Subject = { topic: Topic; parts: Topic[] };
export function subjectOf({ name, about }: { name: string; about: readonly string[] }): Subject {
  const parts = TOPICS.filter(({ id }) => about.some((start) => id.startsWith(start)));
  return { topic: { id: `subject:${name}`, get name() { return t(name); }, make: (level) => one(parts).make(level) }, parts: parts.length > 1 ? parts : [] };
}

const isRight = (o: Option) => o.hint === undefined;
export const rightAnswer = (q: Question) => q.options.find(isRight)!.text;

/** Asks one after the other. It gets harder when you do well, and what you missed comes back two questions later. */
export function createQuiz(topic: Topic, level: number) {
  let asked = 0;
  let good = 0; // right answers in a row
  let back: { question: Question; at: number; lang: Lang }[] = [];
  let last = "";
  let old: Question[] = [];
  return {
    get level() {
      return level;
    },
    /** What you got wrong before: every second question is one of these, as long as there are any. */
    missed: (questions: Question[]) => void (old = shuffled(questions.filter((q) => !back.some((b) => b.question.id === q.id)))),
    next(): Question {
      asked++;
      back = back.filter((b) => b.lang === spoken()); // from before somebody changed the language
      const due = back.find((b) => b.at <= asked);
      back = back.filter((b) => b !== due);
      const before = !due && asked % 2 === 0 ? old[0] : undefined;
      let question: Question = due ? { ...due.question, options: shuffled(due.question.options) }
        : before ? { ...few({ ...before, options: shuffled(before.options) }, 3), before: true }
        : few(topic.make(level), 3);
      for (let i = 0; !due && !before && question.id === last && i < 5; i++) question = few(topic.make(level), 3);
      last = question.id;
      old = old.filter((q) => q.id !== last);
      return question;
    },
    /** `right` is undefined when somebody else was faster. */
    answered(question: Question, right?: boolean) {
      if (right) {
        if (++good % 2 === 0) level = Math.min(5, level + 1);
        return;
      }
      if (!back.some((b) => b.question.id === question.id)) back.push({ question, at: asked + 3, lang: spoken() });
      if (right === undefined) return;
      good = 0;
      level = Math.max(1, level - 1);
    },
  };
}
