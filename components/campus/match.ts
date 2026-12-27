// A game for two on two screens: the paper plane fight and air hockey against a friend. No 3D and no browser in here.
// Everybody moves their own plane or mallet and keeps telling where it is (`more` in friends.ts). What counts is said in words (`act` in meet.ts):
// both hear those in the same order, their own too, and change the score only then. So both come to the same end.
// ponytail: each side is believed about itself (I was hit, that was a goal). Fine among friends, a ranking would need a server that plays along.

/** The first number of a word. */
export const ACT = { quit: 0, ask: 1, pop: 2, throw: 3, hit: 4, goal: 5, answer: 6, late: 7 } as const;

export const READY = 5_000; // ms from "go" to the start, to get there

/** What you tell your friend you are in: the match, or minus that when it is over for you. They see your plane either way. */
export const raceOf = (id: number, over: boolean) => (over ? -id : id);
/** Whether you play alone, after what your friend said last: they never got to the start, or it is over for them and you missed why. */
export const isAlone = ({ id, start, now }: Pick<Match, "id" | "start" | "now">, race?: number) => race !== id && now() > start + 6_000;

export type Match = {
  id: number;
  /** Your rival, by the id the room gave them. */
  foe: number;
  /** 0 is who called. In the games you are always 0 and your rival 1, so this is also who called as you see it. */
  side: 0 | 1;
  /** When it starts, by the server's clock in ms. */
  start: number;
  now: () => number;
  /** The last you heard of theirs, and how many seconds ago that was. The numbers are the same object until there is something new. */
  last: () => { more: number[]; ago: number } | undefined;
  say: (...n: number[]) => void;
};
