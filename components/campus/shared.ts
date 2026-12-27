// What everybody in a room sees the same: what the TV shows, what is in the oven, which lamps are on. No 3D in here.
// The server only passes words on for half a minute, so whoever changed something last tells it again to who comes in later.
import type { Said, Word } from "./meet";

/** `n` are up to four numbers. What they mean is up to whose it is. */
export type State = { n: number[]; text: string; by: number; /** Since when, in ms of the server's clock. */ at: number };
/** `news` is false for what was already so when you came in: then nothing flies about or makes a sound. */
export type Ear = (state: State, news: boolean) => void;
export type Shared = ReturnType<typeof createShared>;

/** Each thing has a number: 0 is the TV, from 10 on it is the kitchen (kitchen.ts), from 50 on the rest of the school (pokes.ts). */
export const TV = 0;
const MOST = 100;

export function createShared() {
  const kept = new Map<number, State>();
  const ears = new Map<number, Set<Ear>>();
  let known = new Set<number>(); // who was here the last time you looked
  let line: { say: (word: Word) => void; now: () => number } | undefined;
  const now = () => line?.now() ?? performance.now();

  /** What somebody said about a thing, you too. */
  function hear({ n: [key, age = 0, ...n] = [], text = "", by, at }: Pick<Said, "n" | "text" | "by" | "at">) {
    if (!Number.isInteger(key) || key < 0 || key >= MOST) return; // made up by somebody
    const since = at - age * 1000;
    const old = kept.get(key);
    if (age && old && old.at > since - 2000) return; // told again, and you know it or something newer
    const state = { n, text, by, at: since };
    kept.set(key, state);
    ears.get(key)?.forEach((ear) => {
      try {
        ear(state, !age);
      } catch (error) {
        console.error(error); // it came from somebody else's computer: nonsense must not stop your game
      }
    });
  }

  return {
    now,
    hear,
    /** From now on others hear what you change. */
    connect: (to: typeof line) => void (line = to),
    get: (key: number) => kept.get(key),
    /** Changes something for everybody. */
    set(key: number, n: number[] = [], text?: string) {
      const word: Word = { kind: "set", n: [key, 0, ...n], text };
      if (line) line.say(word);
      else hear({ ...word, by: 0, at: now() });
    },
    /** Tells you how it is, and whenever it changes. Returns how to stop. */
    on(key: number, ear: Ear) {
      const all = ears.get(key) ?? new Set<Ear>();
      ears.set(key, all.add(ear));
      const state = kept.get(key);
      if (state) ear(state, false);
      return () => void all.delete(ear);
    },
    /** Call it when somebody comes or goes: who is new hears how things are, from the one who changed them, or else from who is here the longest. */
    welcome(here: number[], you: number) {
      const fresh = here.some((id) => !known.has(id));
      known = new Set(here);
      if (!fresh) return;
      for (const [key, { n, text, by, at }] of kept)
        if ((by === you || here.includes(by) ? by : Math.min(you, ...here)) === you)
          line?.say({ kind: "set", n: [key, Math.max(0.001, Math.min(9e4, (now() - at) / 1000)), ...n], text: text || undefined });
    },
  };
}
