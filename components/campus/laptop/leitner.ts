/** Flashcards in five boxes: a card you know moves up a box and stays away longer. */
export type Card = {
  id: string;
  front: string;
  back: string;
  /** 1 to 5 */
  box: number;
  /** The day it comes back, counted like `dayOf`. */
  due: number;
};

const DAYS_AWAY = [0, 1, 3, 7, 14]; // box 1 to 5

/** Days since 1970 where the student lives, so "tomorrow" starts at their midnight. */
export const dayOf = (date: Date) => Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000);

/** Half-written cards never come up. */
export const isDue = (card: Card, day: number) => card.due <= day && card.front.trim() !== "" && card.back.trim() !== "";

/** Also for a unit of a course, or a mistake (../learn.ts). */
export function answer<C extends Pick<Card, "box" | "due">>(card: C, right: boolean, day: number): C {
  const box = right ? Math.min(card.box + 1, DAYS_AWAY.length) : 1;
  return { ...card, box, due: day + DAYS_AWAY[box - 1] };
}

/** The cards still to do in this round. A missed one goes to the back of the line. */
export const nextInLine = (line: string[], right: boolean) => (right ? line.slice(1) : [...line.slice(1), line[0]]);
