// What a paper plane fight asks. Every wrong answer is a mistake people really make, and says what went wrong.

/** An option without a hint is the right one. */
export type Option = { text: string; hint?: string };
export type Question = {
  id: string;
  ask: string;
  options: Option[];
  /** The way to the answer, in one line. */
  why: string;
};
/** `make` invents one at a level from 1 to 5. */
export type Topic = { id: string; name: string; make: (level: number) => Question };

const any = (from: number, to: number) => from + Math.floor(Math.random() * (to - from + 1));
const one = <V>(all: V[]) => all[any(0, all.length - 1)];
export function shuffled<V>(all: V[]) {
  const list = [...all];
  for (let i = list.length - 1; i > 0; i--) {
    const j = any(0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

const n = (value: number) => String(value).replace("-", "−");
/** "+ 5" or "− 5" */
const plus = (value: number) => (value < 0 ? `− ${-value}` : `+ ${value}`);

type Slip = [value: number, hint: string];

/** Three whole numbers to choose from: the right one, then the likeliest slips, then near misses. */
function numbers(ask: string, right: number, slips: Slip[], why: string, unit = ""): Question {
  const options: Option[] = [{ text: n(right) + unit }];
  // A hint never gives the answer away, or guessing would pay
  const near = shuffled([1, -1, 2, -2, 10]).map((d): Slip => [right + d, ask.includes("x") ? `Not quite. Put ${n(right + d)} in for x and check.` : "Not quite. Work it out once more."]);
  for (const [value, hint] of [...shuffled(slips), ...near]) {
    const text = n(value) + unit;
    if (options.length < 3 && Number.isInteger(value) && !options.some((o) => o.text === text)) options.push({ text, hint });
  }
  return { id: ask, ask, options: shuffled(options), why };
}

const equations: ((x: number) => Question)[][] = [
  [
    (x) => {
      const a = any(3, 19);
      return numbers(`x + ${a} = ${n(x + a)}`, x, [
        [x + a + a, `You added ${a}. To undo + ${a}, take ${a} away.`],
        [-x, "Right numbers, wrong way round. Start from the number after the equals sign."],
      ], `${n(x + a)} − ${a} = ${n(x)}`);
    },
    (x) => {
      const a = any(3, 15);
      return numbers(`x − ${a} = ${n(x - a)}`, x, [
        [x - a - a, `You took ${a} away again. To undo − ${a}, add ${a}.`],
      ], `${n(x - a)} + ${a} = ${n(x)}`);
    },
  ],
  [
    (x) => {
      const a = any(2, 9);
      return numbers(`${a}x = ${n(a * x)}`, x, [
        [a * x - a, `${a}x means ${a} times x, so divide by ${a} instead of taking it away.`],
        [a * a * x, `You multiplied. To undo times ${a}, divide by ${a}.`],
      ], `${n(a * x)} ÷ ${a} = ${n(x)}`);
    },
    (q) => {
      const a = any(2, 6);
      return numbers(`x ÷ ${a} = ${n(q)}`, a * q, [
        [q + a, `x is divided by ${a}. Undo that with times ${a}, not plus ${a}.`],
        [q / a, `You divided again. To undo ÷ ${a}, multiply by ${a}.`],
      ], `${n(q)} × ${a} = ${n(a * q)}`);
    },
  ],
  [
    (x) => {
      const [a, b] = [any(2, 7), one([1, -1]) * any(1, 12)];
      const c = a * x + b;
      const undo = b > 0 ? `take ${b} from` : `add ${-b} to`;
      return numbers(`${a}x ${plus(b)} = ${n(c)}`, x, [
        [c - b, `That is ${a}x. One more step: divide by ${a}.`],
        [(c + b) / a, `To undo ${plus(b)}, ${undo} both sides first.`],
        [c / a, `Don't lose the ${plus(b)}: ${undo} both sides first.`],
      ], `${a}x = ${n(c - b)}, so x = ${n(x)}`);
    },
  ],
  [
    (x) => {
      const [a, b] = [any(2, 6), one([1, -1]) * any(1, 9)];
      const c = a * (x + b);
      return numbers(`${a}(x ${plus(b)}) = ${n(c)}`, x, [
        [x + b, `That is x ${plus(b)}. One more step.`],
        [(c - b) / a, `The ${a} also multiplies the ${Math.abs(b)}. Divide both sides by ${a} first.`],
      ], `x ${plus(b)} = ${n(x + b)}, so x = ${n(x)}`);
    },
  ],
  [
    (x) => {
      const [c, more] = [any(2, 4), any(2, 5)];
      const [a, b] = [c + more, one([1, -1]) * any(1, 9)];
      const d = a * x + b - c * x;
      return numbers(`${a}x ${plus(b)} = ${c}x ${plus(d)}`, x, [
        [d - b, `That is ${more}x. One more step: divide by ${more}.`],
        [(d - b) / (a + c), `Take ${c}x from both sides, so ${a}x becomes ${more}x, not ${a + c}x.`],
        [(d + b) / more, `Look at the sign: undo ${plus(b)} on both sides.`],
      ], `${more}x = ${n(d - b)}, so x = ${n(x)}`);
    },
  ],
];

const percents: [percent: number, parts: number, how: (whole: number) => string][] = [
  [10, 10, (w) => `${w} ÷ 10`],
  [50, 2, (w) => `half of ${w}`],
  [25, 4, (w) => `a quarter of ${w}`],
  [20, 10, (w) => `10% is ${w / 10}, twice that`],
  [5, 20, (w) => `10% is ${w / 10}, half of that`],
  [75, 4, (w) => `a quarter is ${w / 4}, three times that`],
  [30, 10, (w) => `10% is ${w / 10}, three times that`],
  [15, 20, (w) => `10% is ${w / 10} and 5% is ${w / 20}`],
];

/** Your own cards work when their answers are short enough to read on a balloon. */
type Pair = { id: string; front: string; back: string };
const firstLine = (text: string) => text.trim().split("\n")[0].trim();

export function cardTopic(id: string, name: string, cards: Pair[]): Topic | undefined {
  const pairs = cards.map((c) => ({ id: c.id, front: c.front.trim().replace(/([.?!:])?\s*\n\s*/g, (_, end = ".") => `${end} `), back: firstLine(c.back), full: c.back.trim().replaceAll("\n", ". ") }))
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
      const wrong = others.slice(0, 2).map((c) => ({ text: c.back, hint: `“${c.back}” is the answer to “${c.front}”` }));
      return { id: card.id, ask: card.front, options: shuffled<Option>([{ text: card.back }, ...wrong]), why: card.full };
    },
  };
}

export const TOPICS: Topic[] = [
  {
    id: "maths:equations",
    name: "Equations",
    make(level) {
      // Mostly at your level, sometimes an easier kind, so that you have to look which it is
      const kind = Math.random() < 0.65 ? level : any(1, level);
      const x = level > 3 && Math.random() < 0.4 ? -any(1, 9) : any(2, 12);
      return one(equations[kind - 1])(x);
    },
  },
  {
    id: "maths:percentages",
    name: "Percentages",
    make(level) {
      const [percent, parts, how] = one(percents.slice(0, 2 + level + (level > 4 ? 1 : 0)));
      const whole = any(2, 6 + level * 2) * 20 * (parts === 4 ? 1 : 2);
      const right = (whole * percent) / 100;
      return numbers(`${percent}% of ${whole}`, right, [
        [whole / percent, `That is ${whole} ÷ ${percent}. ${percent}% means ${percent} of every 100.`],
        [whole - right, "That is what is left over when you take it away."],
        [percent, "The percentage is not the amount yet."],
        [right * 10, "Ten times too much. 10% is one tenth."],
      ], `${how(whole)} = ${right}`);
    },
  },
];

const isRight = (o: Option) => o.hint === undefined;
export const rightAnswer = (q: Question) => q.options.find(isRight)!.text;

/** Asks one after the other. It gets harder when you do well, and what you missed comes back two questions later. */
export function createQuiz(topic: Topic, level: number) {
  let asked = 0;
  let good = 0; // right answers in a row
  let back: { question: Question; at: number }[] = [];
  let last = "";
  return {
    get level() {
      return level;
    },
    next(): Question {
      asked++;
      const due = back.find((b) => b.at <= asked);
      back = back.filter((b) => b !== due);
      let question = due ? { ...due.question, options: shuffled(due.question.options) } : topic.make(level);
      for (let i = 0; !due && question.id === last && i < 5; i++) question = topic.make(level);
      last = question.id;
      return question;
    },
    /** `right` is undefined when somebody else was faster. */
    answered(question: Question, right?: boolean) {
      if (right) {
        if (++good % 2 === 0) level = Math.min(5, level + 1);
        return;
      }
      if (!back.some((b) => b.question.id === question.id)) back.push({ question, at: asked + 3 });
      if (right === undefined) return;
      good = 0;
      level = Math.max(1, level - 1);
    },
  };
}
