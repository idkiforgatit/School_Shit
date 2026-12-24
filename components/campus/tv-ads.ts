// The ads on the TV's YouTube. They are questions about what you learn, dressed up as ads, and there is an ad blocker: it runs on right answers.
import { later } from "./say";

/** `{0}` is what it asks about. */
export const PITCHES = [
  later("Teachers LOVE this one trick"),
  later("You are visitor number 1,000,000! Your prize: a question"),
  later("This video is brought to you by {0}"),
  later("Lonely questions in your area want to be solved"),
  later("9 out of 10 hamsters recommend knowing this"),
  later("Download more brain. Free!"),
  later("Your last chance to know this (until the next ad)"),
  later("Now 100% more {0}, for the same price"),
] as const;

/** Between two ads, in seconds of watching. */
export const EVERY = 150;
export const MOST = 3;
export type Blocker = { on: boolean; /** How many ads it can still block. */ charge: number };
export const NEW: Blocker = { on: true, charge: 0 }; // the first ad gets through, and shows how it is charged

/** An ad comes: does it get through, and what is left of the blocker? */
export const meets = (blocker: Blocker): { through: boolean; blocker: Blocker } =>
  blocker.on && blocker.charge > 0 ? { through: false, blocker: { ...blocker, charge: blocker.charge - 1 } } : { through: true, blocker };
/** You knew the answer to one. */
export const charged = (blocker: Blocker): Blocker => ({ ...blocker, charge: Math.min(MOST, blocker.charge + 1) });
export const readBlocker = (v: unknown): Blocker | undefined => {
  const { on, charge } = (v ?? {}) as Partial<Blocker>;
  return typeof on === "boolean" && Number.isInteger(charge) && charge! >= 0 && charge! <= MOST ? { on, charge: charge! } : undefined;
};
