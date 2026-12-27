// The classes of a room and what is learned in them: material (חומר) that somebody uploaded, and what Claude made of it (teacher.ts).
import type { Riddle } from "./boss";
import type { Course, Probe, Unit } from "./learn";
import type { Beat } from "./lesson";
import { isHebrew, keepSums, type Option, type Question, shuffled, type Topic } from "./questions";

/** What went wrong: too long to read, nothing in it to ask, Claude didn't want to, the key of this server doesn't work (or has no credit), or anything else. */
export type Failure = "long" | "empty" | "refused" | "key" | "broken";
export type Asked = Question & { level: number; /** Which of the units it is about. */ unit?: number };
/** `questions` are short, for the games, and `exam` has longer ones. What was made before there was a learning mode has no units and no exam. */
export type Content = { questions: Asked[]; riddles: Riddle[]; lesson: Beat[]; units?: Omit<Unit, "key">[]; exam?: Asked[] };
export type Material = {
  id: string;
  title: string;
  state: "making" | "ready" | "failed";
  failure?: Failure;
  /** How many units are done while it is being made. Missing until Claude has read the material and knows the units. */
  made?: [done: number, of: number];
  /** How many questions there are, the short ones and those of the exam. */
  count: number;
};
export type Class = { id: string; name: string; materials: Material[] };
/** `on` is false while the server has no key for Claude, and `topic` is what the room is about when somebody made it for that. */
export type Classes = { on: boolean; topic?: string; classes: Class[] };

export const MOST = { topics: 20, classes: 12, materials: 10, files: 12, bytes: 20e6, name: 24, title: 40, text: 60_000, units: 10 };

export const countOf = ({ questions, exam = [] }: Content) => questions.length + exam.length;

/* ---------- reading what Claude wrote: it is told how long things may be, and what doesn't fit in a game is left out ---------- */

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const list = (v: unknown) => (Array.isArray(v) ? v.filter(isRecord) : []);
/** One line of at most `long` letters, or nothing. */
export const line = (v: unknown, long: number) => {
  const text = typeof v === "string" ? v.replace(/[\u2066-\u2069]/g, "").replace(/[\p{Cc}\p{Zs}\p{Zl}\p{Zp}]+/gu, " ").trim() : "";
  return text.length <= long ? keepSums(text) : "";
};

/** One right answer and two or three wrong ones, all different and none longer than `long`. `about` is what is asked. */
function choices(right: unknown, wrong: unknown, about: string, long = 30): Option[] | undefined {
  const options: Option[] = [{ text: line(right, long) }, ...list(wrong).slice(0, 3).map((w) => ({ text: line(w.text, long), hint: line(w.hint, 200) || (isHebrew(about) ? "לא בדיוק. חשבו על זה שוב." : "Not quite. Think about it once more.") }))];
  return options.length > 2 && options.every((o) => o.text) && new Set(options.map((o) => o.text.toLowerCase())).size === options.length ? options : undefined;
}

/** The first thing Claude makes: what the material is about, in units, and what isn't about one unit. */
export function readOutline(from: unknown) {
  const all = isRecord(from) ? from : {};
  const units = list(all.units).flatMap((u): Omit<Unit, "key">[] => {
    const title = line(typeof u.title === "string" ? u.title.trim().slice(0, 44) : "", 44); // cut and not left out: a part of the material would be gone
    const ask = line(u.example, 240);
    const say = (Array.isArray(u.say) ? u.say : []).map((s) => line(s, 240)).filter(Boolean);
    const steps = list(u.steps).map((s) => ({ say: line(s.say, 220), board: line(s.board, 30) || undefined })).filter((s) => s.say);
    return title && say.length ? [{ title, say, example: ask && steps.length > 1 ? { ask, steps } : undefined }] : [];
  });
  const riddles = list(all.riddles).flatMap((r): Riddle[] => {
    const [ask, why] = [line(r.ask, 140), line(r.why, 220)];
    const options = choices(r.right, r.wrong, ask)?.slice(0, 3);
    const clues = Array.isArray(r.clues) ? r.clues.map((c) => line(c, 130)) : [];
    return ask && why && options && clues.length === 3 && clues.every(Boolean) ? [{ ask, why, options, clues }] : [];
  });
  const lesson = list(all.lesson).flatMap((b): Beat[] => {
    const say = line(b.say, 260);
    const options = choices(b.right, b.wrong, say)?.slice(0, 3);
    return say ? [{ say, board: line(b.board, 26) || undefined, answers: options && shuffled(options).map(({ text, hint }) => ({ label: text, hint })) }] : [];
  });
  while (lesson.at(-1)?.answers) lesson.pop(); // it goes on after an answer
  return { title: line(all.title, MOST.title), units: units.slice(0, MOST.units), riddles, lesson: lesson.length > 2 ? lesson : [] };
}

/** Whoever picks the longest answer would be right without knowing anything. */
const givesAway = ({ options }: Asked) => {
  const [right, wrong] = [true, false].map((good) => Math.max(...options.filter((o) => (o.hint === undefined) === good).map((o) => o.text.length)));
  return right > wrong * 1.5 + 8;
};

/** What Claude asks about one unit. */
export type Part = { questions: Asked[]; exam: Asked[] };
const wordsOf = (q: Asked) => new Set(q.ask.replace(/[\u2066-\u2069]/g, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
const rightOf = (q: Asked) => q.options.find((o) => o.hint === undefined)?.text;
/** Without the ones that are there twice, also in nearly the same words: most of them, with the same answer and the same numbers. */
export const once = (all: Asked[]) =>
  all.filter((q, i) => !all.slice(0, i).some((o) => {
    if (o.ask === q.ask) return true;
    if (rightOf(o) !== rightOf(q)) return false;
    const [a, b] = [wordsOf(o), wordsOf(q)];
    const alone = [...a, ...b].filter((word) => !a.has(word) || !b.has(word));
    const both = [...a].filter((word) => b.has(word)).length;
    return !alone.some((word) => /\p{N}/u.test(word)) && both >= 0.6 * Math.min(a.size, b.size);
  }));

export function readPart(from: unknown, unit: number): Part {
  const all = isRecord(from) ? from : {};
  const asked = (from: unknown, mark: string, longest: { ask: number; option: number; why: number }) =>
    once(list(from).flatMap((q, i): Asked[] => {
      const [ask, why] = [line(q.ask, longest.ask), line(q.why, longest.why)];
      const options = choices(q.right, q.wrong, ask, longest.option);
      return ask && why && options ? [{ id: `${mark}${unit}.${i} ${ask}`, ask, why, options, level: Math.max(1, Math.min(5, Math.round(Number(q.level)) || 3)), unit }] : [];
    })).filter((q) => !givesAway(q));
  return { questions: asked(all.questions, "", { ask: 110, option: 30, why: 200 }), exam: asked(all.exam, "x", { ask: 260, option: 75, why: 300 }) };
}

/** Questions for somebody who isn't told the answers. */
function blind(asked: { ask: string; options: Option[] }[]) {
  const sheet = asked.map(({ ask, options }) => ({ ask, options: shuffled(options) }));
  return {
    text: sheet.map(({ ask, options }, i) => `Question ${i + 1}: ${ask}\n${options.map((o, n) => `${n + 1}) ${o.text}`).join("\n")}`).join("\n\n"),
    /** Whether they came to the right answer, for each. Undefined where they left it out. */
    found(answers: unknown) {
      const given = new Map(list(answers).map((a) => [a.question, Number(a.option)]));
      return sheet.map(({ options }, i) => (given.has(i + 1) ? options[given.get(i + 1)! - 1] === options.find((o) => o.hint === undefined) : undefined));
    },
  };
}

/** The questions of a unit for the check, and what is left of them when somebody has answered: only where they came to the same answer. */
export function sheetOf({ questions, exam }: Part) {
  const { text, found } = blind([...questions, ...exam]);
  return {
    text,
    agreed(answers: unknown): Part {
      const right = found(answers);
      return { questions: questions.filter((_, i) => right[i] !== false), exam: exam.filter((_, i) => right[questions.length + i] !== false) };
    },
  };
}

/** The same for the riddles, with the clues and without. Those that you know without a clue are no fun with friends, so they go too. */
export function riddleSheets(riddles: Riddle[]) {
  const [clued, bare] = [blind(riddles.map((r) => ({ ...r, ask: [...r.clues, r.ask].join(" ") }))), blind(riddles)];
  return {
    clued: clued.text,
    bare: bare.text,
    good(withClues: unknown, without: unknown) {
      const [right, known] = [clued.found(withClues), bare.found(without)];
      return riddles.filter((_, i) => right[i] !== false && !known[i]);
    },
  };
}

/* ---------- asking about it ---------- */

/** Everything comes once before anything comes again, the ones about as hard as you are good first. */
export function studyTopic(id: string, name: string, questions: Asked[]): Topic {
  const times = new Map<Asked, number>();
  const least = <V>(all: V[], by: (v: V) => number) => {
    const low = Math.min(...all.map(by));
    return all.filter((v) => by(v) === low);
  };
  return {
    id,
    name,
    make(level) {
      const fresh = least(questions, (q) => times.get(q) ?? 0);
      const question = shuffled(least(fresh, (q) => Math.abs(q.level - level)))[0];
      times.set(question, (times.get(question) ?? 0) + 1);
      return { ...question, options: shuffled(question.options) };
    },
  };
}

/** What is in the material of a class as a course. Parts with too little to ask are left out, and old material without parts is one. */
export function classCourse(id: string, name: string, materials: { id: string; title: string }[], contents: Content[]): Course {
  const units: Unit[] = [];
  const topics: Topic[] = [];
  const tests: Topic[] = [];
  let count = 0;
  contents.forEach(({ questions, units: parts = [], exam = [] }, i) => {
    const ours = (q: Asked) => ({ ...q, id: `${materials[i].id} ${q.id}`, level: Math.ceil((q.level * 3) / 5) }); // from 1 to 3
    const [short, real] = [questions.map(ours), exam.map(ours)];
    const all = [...short, ...real];
    const good = parts.map((part, u) => ({ part, u, about: all.filter((q) => q.unit === u) })).filter((p) => p.about.length > 3);
    for (const { part, u, about } of good.length ? good : [{ part: { title: materials[i].title, say: [] }, u: 0, about: all }]) {
      const key = `${materials[i].id}/${u}`;
      units.push({ ...part, key });
      topics.push(studyTopic(key, part.title, about));
      const like = about.filter((q) => real.includes(q));
      tests.push(like.length ? studyTopic(key, part.title, like) : topics.at(-1)!);
      count += about.length;
    }
  });
  return { id, name, units, count, ask: (unit, level, real) => ({ ...(real ? tests : topics)[unit].make(level), unit }) satisfies Probe };
}
