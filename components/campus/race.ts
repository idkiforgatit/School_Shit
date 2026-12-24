// What a race on the old railway needs besides the ride (rail.ts): the questions that everybody gets, riders played by the computer, and who comes first.
import type { Question } from "./questions";
import type { createRail } from "./rail";
import { later, t } from "./say";

const isText = (v: unknown, long: number): v is string => typeof v === "string" && v.length > 0 && v.length <= long;

/** For friends to read. Leaves out the last ones when it gets too long to send. */
export function writeQuestions(questions: Question[], most = 9000) {
  const all = questions.map(({ ask, why, options }) => [ask, why, options.map(({ text, hint }) => (hint === undefined ? [text] : [text, hint]))]);
  while (all.length > 1 && JSON.stringify(all).length > most) all.pop();
  return JSON.stringify(all);
}

/** What a friend sent, or nothing if there is anything wrong with it. */
export function readQuestions(from: string): Question[] | undefined {
  try {
    const all = JSON.parse(from) as unknown;
    if (!Array.isArray(all) || !all.length || all.length > 20) return;
    return all.map(([ask, why, options]: [unknown, unknown, unknown], i) => {
      if (!isText(ask, 400) || !isText(why, 800) || !Array.isArray(options) || options.length !== 3) throw new Error("not a question");
      const read = options.map(([text, hint]: [unknown, unknown]) => {
        if (!isText(text, 200) || (hint !== undefined && !isText(hint, 800))) throw new Error("not an answer");
        return hint === undefined ? { text } : { text, hint };
      });
      if (read.filter((o) => !("hint" in o)).length !== 1) throw new Error("not one right answer");
      return { id: `${i} ${ask}`, ask, why, options: read };
    });
  } catch {
    return;
  }
}

/** Rides for one of the computer's friends: call it every frame, before the rail's own tick. Gives whether it goes full speed. `skill` is from 0 to 1. */
export function createRider(rail: ReturnType<typeof createRail>, skill: number, luck: () => number) {
  let [since, sure, asked, watched] = [0, false, "", -1];
  let thinks = 0;
  return (delta: number) => {
    const { asking } = rail;
    since += delta;
    if (asking && asking.question.id !== asked) {
      [asked, since, sure] = [asking.question.id, 0, false];
      thinks = 3.2 + (1 - skill) * 4 + luck() * 3;
    }
    if (!asking) [asked, sure] = ["", false];
    else if (!sure && since > thinks) {
      const right = asking.question.options.findIndex((o) => o.hint === undefined);
      rail.take(luck() < 0.62 + skill * 0.33 ? right : (right + 1 + Math.floor(luck() * 2)) % 3);
      sure = true;
    }
    const ahead = asking ? undefined : rail.items.find((o) => o.kind === "light" && !o.gone && o.at > rail.at);
    if (ahead && ahead.at !== watched && ahead.at - rail.at < 15) {
      watched = ahead.at;
      if (luck() < 0.75 + skill * 0.2) rail.take(ahead.lane);
    }
    return sure;
  };
}

/** The order of everybody, the first one first: who is there already by time, the others by how far they are. */
export const inOrder = <R extends { far: number; ms?: number }>(riders: R[]) => riders.toSorted((a, b) => (a.ms ?? Infinity) - (b.ms ?? Infinity) || b.far - a.far);

export const nth = (n: number) => (n < 5 ? t([later("1st"), later("2nd"), later("3rd"), later("4th")][n - 1]) : t`${n}th`);
