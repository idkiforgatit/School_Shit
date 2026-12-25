// The Boss exam: the whole room against one giant exam paper. Everybody holds another part of each question, so you have to tell each other.
// Everybody hears the same words in the same order (meet.ts), so everybody comes to the same end.
import type { Said } from "./meet";
import { isHebrew, type Option, own, type Question, shuffled } from "./questions";
import { spoken } from "./say";

/** A question in parts. A clue may have a second line. */
export type Riddle = { ask: string; clues: string[]; options: Option[]; why: string };
export type Fight = {
  /** The call it began with (calls.ts). */
  id: number;
  players: number[];
  riddles: Riddle[];
  /** Counts up. The riddle it is about comes first in `queue`. */
  round: number;
  queue: number[];
  points: number;
  hearts: number;
  /** When this question came, or when it was answered: the server's time, in ms. */
  since: number;
  /** What everybody picked, or -1 for having read the answer. */
  votes: Record<number, number>;
  /** Clues that were shouted, for all to see. */
  shouts: number[];
  /** How the question ended. `hit` is what the exam lost. */
  told?: { right: boolean; pick?: number; hit: number };
  /** Every question so far, by its place in `riddles`. */
  log: { riddle: number; right: boolean }[];
  over?: "won" | "lost";
};

export const CLUES = 3;
export const HEARTS = 3;
/** What a right answer takes off the 100 points, and what is left of that when somebody had to shout. */
export const HIT = { strong: 20, weak: 14 };
/** How long you can think, and read what was right, in ms. */
export const LONG = 75_000;
export const READ = 14_000;
const EARLY = 400; // clocks differ a little

export const begin = (id: number, players: number[], riddles: Riddle[], at: number): Fight =>
  ({ id, players, riddles, round: 0, queue: riddles.map((_, i) => i), points: 100, hearts: HEARTS, since: at, votes: {}, shouts: [], log: [] });

export const riddleOf = (fight: Fight) => fight.riddles[fight.queue[0]];
/** Which clue a player holds. With more than three of you, two hold the same. */
export const clueOf = ({ players, round }: Fight, id: number) => (players.indexOf(id) + round) % CLUES;

/** The question is over, with what most of you picked. */
function end(fight: Fight, at: number): Fight {
  const { votes, players, shouts } = fight;
  const picks = players.flatMap((id) => (votes[id] >= 0 ? [votes[id]] : []));
  const count = (pick: number) => picks.filter((p) => p === pick).length;
  const best = picks.toSorted((a, b) => count(b) - count(a))[0];
  const pick = best !== undefined && picks.every((p) => p === best || count(p) < count(best)) ? best : undefined; // as many for two answers is no answer
  const right = pick !== undefined && riddleOf(fight).options[pick].hint === undefined;
  const hit = right ? Math.min(fight.points, shouts.length ? HIT.weak : HIT.strong) : 0;
  const [points, hearts] = [fight.points - hit, fight.hearts - Number(!right)];
  return { ...fight, points, hearts, since: at, votes: {}, told: { right, pick, hit }, log: [...fight.log, { riddle: fight.queue[0], right }], over: points <= 0 ? "won" : hearts <= 0 ? "lost" : undefined };
}

function next(fight: Fight, at: number): Fight {
  const [now, ...rest] = fight.queue;
  const queue = fight.told?.right ? rest : [...rest, now]; // what you missed comes back
  return { ...fight, round: fight.round + 1, queue: queue.length ? queue : fight.riddles.map((_, i) => i), since: at, votes: {}, shouts: [], told: undefined };
}

/** What a word changes. Gives the same object when it changes nothing. */
export function hearFight(fight: Fight, { kind, of, by, at, n = [] }: Said): Fight {
  if ((of !== fight.id && kind !== "gone") || fight.over) return fight;
  if (kind === "no" || kind === "gone") {
    const gone = n[0] ?? by; // somebody else may notice that you are gone
    if (!fight.players.includes(gone)) return fight;
    const players = fight.players.filter((id) => id !== gone);
    return players.length ? settle({ ...fight, players }, at) : { ...fight, players, over: "lost" };
  }
  if (n[0] !== fight.round) return fight; // meant for an earlier question
  if (kind === "turn") return at < fight.since + (fight.told ? READ : LONG) - EARLY ? fight : fight.told ? next(fight, at) : end(fight, at);
  if (!fight.players.includes(by)) return fight;
  if (kind === "shout") return fight.told || !(n[1] in riddleOf(fight).clues) || fight.shouts.includes(n[1]) ? fight : { ...fight, shouts: [...fight.shouts, n[1]] };
  if (kind !== "vote" || !(fight.told ? n[1] === -1 : n[1] in riddleOf(fight).options) || fight.votes[by] === n[1]) return fight;
  return settle({ ...fight, votes: { ...fight.votes, [by]: n[1] } }, at);
}

/** Goes on as soon as all of you say the same. From six on two hold every clue, and one in six may be asleep or of another opinion. */
function settle(fight: Fight, at: number): Fight {
  const { players, votes } = fight;
  const enough = players.length - Math.floor(players.length / 6);
  if (!players.some((id) => votes[id] !== undefined && players.filter((o) => votes[o] === votes[id]).length >= enough)) return fight;
  return fight.told ? next(fight, at) : end(fight, at);
}

/* ---------- the riddles ---------- */

const right = (q: Question) => q.options.find((o) => o.hint === undefined)!.text;

/** Works for whatever you learn: everybody gets something that is right or wrong, and together you count. */
export function countRiddle(next: () => Question, luck = Math.random): Riddle {
  const all: Question[] = [];
  for (let i = 0; i < 12 && all.length < CLUES; i++) {
    const q = next();
    if (!all.some((o) => o.ask === q.ask)) all.push(q);
  }
  while (all.length < CLUES) all.push(next());
  const told = all.map((q) => (luck() < 0.55 ? right(q) : q.options.filter((o) => o.hint !== undefined)[Math.floor(luck() * (q.options.length - 1))].text));
  const count = told.filter((text, i) => text === right(all[i])).length;
  const near = count === 0 ? [0, 1, 2] : count === CLUES ? [1, 2, 3] : [count - 1, count, count + 1];
  const hebrew = spoken() === "he" || isHebrew(all[0].ask); // what you learn can be in Hebrew while the game is not
  const wrong = all.flatMap((q, i) => (told[i] === right(q) ? [] : [`${own(q.ask)}${/[?.:!]$/.test(q.ask) ? "" : ":"} ${own(right(q))}, ${hebrew ? "לא" : "not"} ${own(told[i])}.`]));
  return {
    ask: hebrew ? "כמה מהרמזים שלכם נכונים?" : "How many of your clues are right?",
    clues: all.map((q, i) => `${q.ask}\n${isHebrew(q.ask) ? "\u200f" : ""}${own(told[i])}`),
    options: near.map((n) => (n === count ? { text: String(n) } : { text: String(n), hint: hebrew ? `לא ${n}. עברו על הרמזים שוב, אחד אחד.` : `Not ${n}. Go through your clues again, one by one.` })),
    why: wrong.join("\n") || (hebrew ? "שלושתם נכונים." : "All three are right."),
  };
}

const isText = (v: unknown, long: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= long;

/** For friends to read. Leaves out the last ones when it gets too long to send. */
export function writeRiddles(riddles: Riddle[], most = 9000) {
  const all = riddles.map(({ ask, clues, options, why }) => [ask, clues, options.map(({ text, hint }) => (hint === undefined ? [text] : [text, hint])), why]);
  while (all.length > 1 && JSON.stringify(all).length > most) all.pop();
  return JSON.stringify(all);
}

/** What a friend sent, or nothing if there is anything wrong with it. */
export function readRiddles(from: string): Riddle[] | undefined {
  try {
    const all = JSON.parse(from) as unknown;
    if (!Array.isArray(all) || !all.length || all.length > 20) return;
    return all.map(([ask, clues, options, why]: unknown[]) => {
      if (!isText(ask, 400) || !isText(why, 1200) || !Array.isArray(clues) || clues.length !== CLUES || !clues.every((c) => isText(c, 400)) || !Array.isArray(options) || options.length !== 3) throw new Error("not a riddle");
      const read = options.map(([text, hint]: unknown[]) => {
        if (!isText(text, 200) || (hint !== undefined && !isText(hint, 800))) throw new Error("not an answer");
        return hint === undefined ? { text } : { text, hint };
      });
      if (read.filter((o) => !("hint" in o)).length !== 1) throw new Error("not one right answer");
      return { ask, clues, options: read, why };
    });
  } catch {
    return;
  }
}

/** What one exam asks: riddles made for this class if there are any, and some that count. */
export const examOf = (made: Riddle[], next: () => Question) =>
  shuffled([...shuffled(made).slice(0, 7), ...Array.from({ length: 10 - Math.min(7, made.length) }, () => countRiddle(next))]).map((r) => ({ ...r, options: /^\d$/.test(r.options[0].text) ? r.options : shuffled(r.options) }));
