// What a race on the old railway needs besides the ride (rail.ts): the questions that everybody gets, and who comes first.
import type { Question } from "./questions";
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

/** The order of everybody, the first one first: who is there already by time, the others by how far they are. */
export const inOrder = <R extends { far: number; ms?: number }>(riders: R[]) => riders.toSorted((a, b) => (a.ms ?? Infinity) - (b.ms ?? Infinity) || b.far - a.far);

export const nth = (n: number) => (n < 5 ? t([later("1st"), later("2nd"), later("3rd"), later("4th")][n - 1]) : t`${n}th`);
