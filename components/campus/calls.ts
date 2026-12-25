// What friends call each other to: a קטלה on somebody, a race on the old railway, the Boss exam, or a game for two (match.ts). Everybody hears the same words in the same order, so everybody comes to the same end.
import type { Said } from "./meet";

/**
 * Your friends have the id the room gave them, and the ones the computer plays are -1, -2 and -3, with Michael as -4. In the building everybody
 * has a number: 0 is you, then come the computer's friends (FRIENDS, in order), Michael, and your real friends.
 */
export const MICHAEL = 4;
/** Michael only gets jumped on, and never jumps. */
export const HAMSTER = -MICHAEL;
export const numberOf = (id: number, you: number) => (id === you ? 0 : id < 0 ? -id : MICHAEL + id);
/** The computer's friends make room for real ones: with two of those, only Noa is still here. */
export const botsWith = (guests: number) => [1, 2, 3].filter((n) => n > guests);

const ALL = ["pile", "race", "boss", "planes", "hockey"] as const;
export type Call = {
  id: number;
  kind: (typeof ALL)[number];
  by: number;
  /** Who gets jumped on. */
  on: number;
  /** All times are the server's, in ms. */
  at: number;
  /** Who takes part, the caller first. */
  joined: number[];
  /** Who doesn't want to. */
  not: number[];
  /** When it began. A pile has a spot, and `out` when who it was for got away. */
  begun?: { at: number; x: number; z: number; out: boolean };
  /** Who it was for said no or is gone, or who called the race left. */
  off?: boolean;
  /** For a race: the luck of the track, which way it goes, and the questions as text. The exam has only those. */
  seed: number;
  up: boolean;
  text: string;
};
export type Calls = { [K in Call["kind"]]?: Call };

/** How long you can join, in ms. */
export const ASK = { pile: 10_000, race: 25_000, boss: 25_000, planes: 25_000, hockey: 25_000 };
const LATE = 4_000; // after that nobody is going to begin it any more
/** The railway has carts for four, and a room holds 24: all of them on one, or in front of the exam. */
export const MOST = { pile: 23, race: 4, boss: 24, planes: 2, hockey: 2 };
/** A game for two: it needs both, and once it runs others can call one too. */
export const isDuo = ({ kind }: Pick<Call, "kind">) => MOST[kind] === 2;
export const COUNT = 6_000; // from "go" to the start of a race or an exam, for everybody to load

/** How long a pile lasts, in ms, see `times` in pile.ts. The computer's friends make it three at least, and more than eight are quicker. */
export const lasts = ({ joined }: Call) => 8_700 + 780 * Math.min(8, Math.max(3, joined.length));

/** Still waiting for people. */
export const isOpen = (call: Call | undefined, now: number) => Boolean(call && !call.begun && !call.off && now < call.at + ASK[call.kind] + LATE);
/** Nobody can call another one yet. */
export const isOn = (call: Call | undefined, now: number) => isOpen(call, now) || Boolean(call?.begun && now < call.begun.at + (call.kind === "pile" ? lasts(call) : isDuo(call) ? 1500 : COUNT));

/** Somebody left the room: out of every call that is still open, and what can't begin without them is off. */
function without(calls: Calls, id: number, at: number): Calls {
  let next = calls;
  for (const call of ALL.map((kind) => calls[kind])) {
    if (!call || !isOpen(call, at) || ![call.by, call.on, ...call.joined, ...call.not].includes(id)) continue;
    const joined = call.joined.filter((o) => o !== id);
    // Who begins it, see use-friends.ts
    const host = call.kind === "pile" && (call.on > 0 || call.by < 0) ? call.on : call.by;
    next = { ...next, [call.kind]: { ...call, joined, not: call.not.filter((o) => o !== id), off: id === host || !joined.length } };
  }
  return next;
}

/** What a word changes. Gives the same object when it changes nothing. */
export function hear(calls: Calls, { kind, seq, by, at, of, n = [], text = "" }: Said): Calls {
  if (kind === "gone") return without(calls, by, at);
  if (kind === "pile" || kind === "race" || kind === "boss" || kind === "planes" || kind === "hockey") {
    if (isOn(calls[kind], at)) return calls;
    // Only on somebody who can be here, and by who said it or one of the computer's friends
    if (kind === "pile" && !(Number.isInteger(n[0]) && n[0] >= HAMSTER && [undefined, -1, -2, -3].includes(n[1]))) return calls;
    const caller = kind === "pile" && n[1] < 0 ? n[1] : by; // the computer's friends call too
    return { ...calls, [kind]: { id: seq, kind, by: caller, on: kind === "pile" ? n[0] : 0, at, joined: [caller], not: [], seed: n[0] ?? 0, up: n[1] === 1, text } };
  }
  const call = ALL.map((kind) => calls[kind]).find((c) => c && c.id === of);
  if (!call || !isOpen(call, at)) return calls;
  const next = (change: Partial<Call>) => ({ ...calls, [call.kind]: { ...call, ...change } });
  if (kind === "in" && by !== call.on && !call.joined.includes(by) && call.joined.length < MOST[call.kind]) return next({ joined: [...call.joined, by], not: call.not.filter((id) => id !== by) });
  if (kind === "no") {
    if (by === (call.kind === "pile" ? call.on : call.by)) return next({ off: true });
    if (by !== call.by && !call.not.includes(by)) return next({ not: [...call.not, by], joined: call.joined.filter((id) => id !== by) });
  }
  // Only who it is for says where it happens, or the caller for one of the computer's friends
  if (kind === "spot" && call.kind === "pile" && (by === call.on || call.on < 0) && n.length > 1) return next({ begun: { at, x: n[0], z: n[1], out: n[2] === 1 && call.on !== HAMSTER } }); // Michael always gets it
  if (kind === "go" && call.kind !== "pile" && by === call.by) return next(isDuo(call) && call.joined.length < 2 ? { off: true } : { begun: { at, x: 0, z: 0, out: false } });
  return calls;
}
