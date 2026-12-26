// Learning for real: a course that explains, works an example out and practises until you can do it, and a test with a grade.
// What it is about is always material somebody uploaded, and the words are Claude's (study.ts). On screen in learn-panel.tsx.
import { answer, dayOf } from "./laptop/leitner";
import { isRecord } from "./laptop/saved";
import { few, isHebrew, type Question, shuffled } from "./questions";

/** One idea. `key` starts with the id of its material. */
export type Unit = { key: string; title: string; /** Michael explains it, a thought at a time. */ say: string[]; example?: { ask: string; steps: { say: string; board?: string }[] } };
export type Probe = Question & { unit: number };
export type Course = {
  id: string;
  name: string;
  units: Unit[];
  /** The next one about a unit, about as hard as `level`, from 1 to 3. What you had least often comes first. `real` ones are like in a test at school, as long as there are any. */
  ask: (unit: number, level: number, real?: boolean) => Probe;
  /** How many different ones there are. */
  count: number;
};

/* ---------- how far you are ---------- */

/** A unit you practised: like a flashcard, it comes back after longer and longer. */
export type Mark = { box: number; due: number };
/** One you got wrong. */
export type Missed = Mark & { probe: Probe };
export type Grade = { course: string; name: string; right: number; of: number; at: number };
export type Learned = { units: Record<string, Mark>; missed: Missed[]; grades: Grade[] };
export const NOTHING: Learned = { units: {}, missed: [], grades: [] };
const MOST = { missed: 80, grades: 40 };
export const today = () => dayOf(new Date());

/** Four of the last five right the first time: then you can do it. After ten that is enough for now. */
export const ENOUGH = { last: 5, right: 4, most: 10 };
export function standing(tries: boolean[]): "going" | "passed" | "stuck" {
  const last = tries.slice(-ENOUGH.last);
  if (last.length === ENOUGH.last && last.filter(Boolean).length >= ENOUGH.right) return "passed";
  return tries.length >= ENOUGH.most ? "stuck" : "going";
}

/** After practising a unit. One you know that isn't due yet stays where it is, or it would stay away too long. */
export function practised(learned: Learned, key: string, passed: boolean, day: number): Learned {
  const was = learned.units[key];
  return was && passed && was.due > day ? learned : { ...learned, units: { ...learned.units, [key]: answer(was ?? { box: 1, due: day }, passed, day) } };
}

/** After your first try at a question: a wrong one waits in your mistakes until you had it right on two days. */
export function tried(learned: Learned, probe: Probe, right: boolean, day: number): Learned {
  const was = learned.missed.find((m) => m.probe.id === probe.id);
  if (right && (!was || was.due > day)) return learned;
  const others = learned.missed.filter((m) => m !== was);
  const now = right ? answer(was!, true, day) : { probe, box: 1, due: day };
  return { ...learned, missed: now.box > 2 ? others : [...others, now].slice(-MOST.missed) };
}
export const dueMistakes = ({ missed }: Learned, day: number) => missed.filter((m) => m.due <= day);

/** Two of three right the first time: then you still know it. */
export const EACH = { ask: 3, right: 2 };
/** Questions about the units with these `keys`, all mixed: seeing which idea it takes is half of knowing it. */
export function drawRepeat({ units, ask }: Course, keys: string[]): Probe[] {
  const about = keys.map((key) => units.findIndex((u) => u.key === key)).filter((i) => i >= 0).slice(0, 5);
  const line: Probe[] = [];
  for (let level = 1; level <= EACH.ask; level++) {
    const order = shuffled(about);
    if (order[0] === line.at(-1)?.unit) order.push(order.shift()!); // never the same one twice in a row
    line.push(...order.map((unit) => ask(unit, level)));
  }
  return line;
}

/* ---------- the test ---------- */

export type Test = {
  name: string;
  /** The class it is about. */
  about: string;
  questions: (Probe & { unitName: string })[];
  /** Your answer to each, or null. */
  picks: (number | null)[];
  /** The ones you want to look at again. */
  marked: number[];
  /** When it has to be in, in ms. */
  ends?: number;
  /** You handed it in. */
  done?: true;
};
export const MINUTES = 1.5; // for one question

/** As many from every unit, and no question twice. The short ones of the games only fill it up. */
export function drawTest({ id, name, units, ask }: Course, many: number): Test {
  const order = shuffled(units.map((_, i) => i));
  const questions: Test["questions"] = [];
  const has = (q: Probe) => questions.some((o) => o.id === q.id || o.ask === q.ask);
  for (const real of [true, false]) for (let round = 0, dry = 0; questions.length < many && dry < order.length; round++) {
    const unit = order[round % order.length];
    let probe: Probe | undefined;
    for (let go = 0; go < 25 && (!probe || has(probe)); go++) probe = ask(unit, 1 + (round % 3), real);
    if (!probe || has(probe)) dry++;
    else {
      dry = 0;
      questions.push({ ...few(probe, 4), unitName: units[unit].title });
    }
  }
  const mixed = shuffled(questions);
  return { name, about: id, questions: mixed, picks: mixed.map(() => null), marked: [] };
}
export const isRight = ({ questions, picks }: Test, i: number) => picks[i] !== null && questions[i].options[picks[i]]?.hint === undefined;
export const pointsOf = (test: Test) => test.questions.filter((_, i) => isRight(test, i)).length;
export const gradeOf = (right: number, of: number) => Math.round((100 * right) / of);

/** How each part of it went, the weakest first. */
export function partsOf(test: Test) {
  const parts = new Map<string, { name: string; right: number; of: number; isHebrew: boolean }>();
  for (const [i, { unitName }] of test.questions.entries()) {
    const part = parts.get(unitName) ?? { name: unitName, right: 0, of: 0, isHebrew: isHebrew(unitName) };
    parts.set(unitName, { ...part, right: part.right + Number(isRight(test, i)), of: part.of + 1 });
  }
  return [...parts.values()].sort((a, b) => a.right / a.of - b.right / b.of);
}

/** Handed in: a grade, and what was wrong goes to your mistakes. */
export function handIn(learned: Learned, test: Test, at: number): Learned {
  const day = dayOf(new Date(at));
  const after = test.questions.reduce((now, q, i) => tried(now, q, isRight(test, i), day), learned);
  return { ...after, grades: [...after.grades, { course: test.about, name: test.name, right: pointsOf(test), of: test.questions.length, at }].slice(-MOST.grades) };
}

/* ---------- what was saved can be broken ---------- */

const isMark = (v: unknown): v is Mark & Record<string, unknown> => isRecord(v) && Number.isInteger(v.box) && Number(v.box) >= 1 && Number(v.box) <= 5 && typeof v.due === "number";
const isProbe = (v: unknown): v is Probe & Record<string, unknown> =>
  isRecord(v) && [v.id, v.ask, v.why].every((x) => typeof x === "string") && typeof v.unit === "number" &&
  Array.isArray(v.options) && v.options.length > 1 && v.options.every((o) => isRecord(o) && typeof o.text === "string" && (o.hint === undefined || typeof o.hint === "string")) && v.options.filter((o) => o.hint === undefined).length === 1;

export function readLearned(from: unknown): Learned | undefined {
  if (!isRecord(from)) return;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter(isRecord) : []);
  return {
    units: Object.fromEntries(Object.entries(isRecord(from.units) ? from.units : {}).filter((e): e is [string, Mark] => isMark(e[1]))),
    missed: list(from.missed).filter((m) => isMark(m) && isProbe(m.probe)) as unknown as Missed[],
    grades: list(from.grades).filter((g) => typeof g.name === "string" && typeof g.course === "string" && [g.right, g.of, g.at].every(Number.isFinite) && Number(g.of) > 0) as unknown as Grade[],
  };
}
export function readTest(from: unknown): Test | null | undefined {
  if (!isRecord(from) || typeof from.name !== "string" || typeof from.about !== "string" || !Array.isArray(from.questions) || !from.questions.length || !from.questions.every((q) => isProbe(q) && isRecord(q) && typeof q.unitName === "string")) return;
  const test = from as Test;
  if (!Array.isArray(test.picks) || test.picks.length !== test.questions.length || !test.picks.every((p, i) => p === null || p in test.questions[i].options) || !Array.isArray(test.marked)) return;
  return test;
}
