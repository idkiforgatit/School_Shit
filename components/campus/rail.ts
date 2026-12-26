// The rail chase, without any 3D. Three tracks side by side, Blot behind you, and walls with three arches, an answer over each.
// The right arch boosts you, behind a wrong one you crash and Blot catches up. Between the walls some tracks are blocked, trains come
// towards you, and here and there the tracks are missing for a few metres: you fly over that. In a race Blot only holds you up.
import type { Question } from "./questions";

/** Metres from the start. A "block" shuts its track, a "light" is there to collect, and a "train" passes you there. */
export type Item = { at: number; lane: 0 | 1 | 2; kind: "block" | "light" | "train"; gone?: boolean };
/** All three tracks are missing. */
export type Jump = { at: number; long: number };
export type News =
  | { kind: "ask"; question: Question }
  | { kind: "right"; question: Question; lane: number; again: boolean }
  | { kind: "wrong"; question: Question; lane: number; hint: string }
  | { kind: "bump" }
  | { kind: "light" }
  | { kind: "near" } // Blot is right behind you
  | { kind: "caught" } // and in a race it holds you up
  | { kind: "over"; won: boolean };
export type Rail = ReturnType<typeof createRail>;

export const GATES = 8;
const FIRST = 45; // metres before anything happens
const OPEN = 118; // from a wall to the next question
const ASK = 104; // from the question to its wall
const LAST = 95; // from the last wall to the station
const QUIET = 720; // a ride without Blot
const CRUISE = 12.5; // metres a second
const FAST = 25;
const FAR = 34; // Blot never falls further behind
const START_GAP = 24;
const LOCK = 7; // so near to a wall you can't change tracks any more
const TRAIN = 6; // metres you go while it passes
/** After which walls the tracks are missing for a bit, and after which a train comes. */
const JUMPS = [1, 2, 4, 6];
const TRAINS = [0, 3, 5];

const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

/** How long you get for a question, in seconds. Who is sure can go faster. */
const reading = ({ ask, options }: Question) => 10 + 0.09 * (ask.length + options.reduce((sum, o) => sum + o.text.length, 0));

/** What lies on the tracks between the walls: every row leaves at least one free. */
function strew(gates: number, length: number, luck: () => number): Item[] {
  const any = () => Math.floor(luck() * 3) as Item["lane"];
  const items: Item[] = [];
  const stretches = gates ? Array.from({ length: gates }, (_, i) => FIRST + i * (OPEN + ASK) + (i ? 62 : 16)) : Array.from({ length: Math.floor((length - 160) / 60) }, (_, i) => 60 + i * 60);
  for (const [i, from] of stretches.entries()) {
    let open = any();
    for (let row = 0; row < (gates && i ? 3 : 2); row++) {
      const at = from + row * 19;
      const blocked = gates ? ([0, 1, 2] as const).filter((lane) => lane !== open && (i > 2 || lane !== (open + 1 + (row % 2)) % 3)) : [];
      // The last row before a question has the train: nothing stands in its way after that
      const train = row === 2 && TRAINS.includes(i - 1) ? blocked[0] : undefined;
      for (const lane of blocked) items.push({ at, lane, kind: lane === train ? "train" : "block" });
      for (const off of [-5, -2, 1]) items.push({ at: at + off, lane: open, kind: "light" });
      open = ((open + 1 + Math.floor(luck() * 2)) % 3) as Item["lane"];
    }
  }
  return items;
}

/** `skill`, 0 to 1, is how good Blot is. A `quiet` ride has no Blot and no questions. `luck` makes the same line for everybody in a `race`, and `start` is the track you begin on. */
export function createRail({ next, skill, quiet = false, race = false, luck = Math.random, start = 0 }: { next: () => Question; skill: number; quiet?: boolean; race?: boolean; luck?: () => number; start?: number }) {
  const gates = quiet ? 0 : GATES;
  const length = quiet ? QUIET : FIRST + gates * (OPEN + ASK) + LAST;
  const wall = (i: number) => FIRST + i * (OPEN + ASK) + OPEN + ASK;
  const items = strew(gates, length, luck);
  const jumps: Jump[] = gates ? JUMPS.map((i) => ({ at: wall(i) + 34, long: 12 })) : [{ at: 236, long: 12 }, { at: 476, long: 12 }];
  const missed = new Set<string>();
  let lane = start; // the one you are on, or hop to
  let side = start; // where the cart is: 0 to 2
  let at = 0;
  let speed = 0;
  let gap = START_GAP;
  let owed = 0; // metres that Blot is about to lose, or win
  let boost = 0; // seconds
  let stun = 0;
  let passed = 0;
  let question: Question | undefined;
  let chosen = false; // you went for an arch
  let held = false; // you read what was wrong
  let over: "won" | "lost" | undefined;
  let close = false;
  let crashed = false; // after it you read why

  return {
    length,
    items,
    jumps,
    /** How far you are over a gap in the tracks, from 0 to 1. */
    get air() {
      const jump = jumps.find((j) => at > j.at && at < j.at + j.long);
      return jump ? (at - jump.at) / jump.long : 0;
    },
    /** How far the nth wall is from the start. */
    wall,
    /** Goes to the next track, or to one of the three. */
    steer(by: -1 | 1) {
      this.take(lane + by);
    },
    take(to: number) {
      if (over || held || (question && wall(passed) - at < LOCK)) return;
      lane = clamp(to, 0, 2);
      chosen = Boolean(question);
    },
    /** On with it, after reading what was wrong. */
    leave: () => void (held = false),
    get lane() { return lane; },
    get side() { return side; },
    get at() { return at; },
    get speed() { return speed; },
    /** How far Blot is behind you, in metres. */
    get gap() { return gap; },
    get boost() { return boost; },
    get held() { return held; },
    get passed() { return passed; },
    get over() { return over; },
    /** What it asks now, and how far its wall is. */
    get asking() { return question && { question, far: wall(passed) - at }; },
    /** `go`: full speed into the wall, when you are sure. */
    tick(delta: number, go: boolean): News[] {
      const news: News[] = [];
      if (held) return news;
      const before = at;
      const wanted = over === "lost" ? 0
        : this.air ? Math.max(speed, 14) // no brakes up there
        : stun > 0 ? 4.5
        : boost > 0 ? FAST
        : question ? (go ? FAST : chosen ? CRUISE : clamp((ASK / reading(question)) * (passed ? 1 : 0.85), 5.5, CRUISE))
        : CRUISE;
      const brakes = Math.sqrt(Math.max(0, 14 * (length - at))); // rolls out at the station
      speed += (Math.min(wanted, brakes) - speed) * (1 - Math.exp(-delta * (stun > 0 ? 9 : 3.2)));
      at = Math.min(length, at + Math.min(speed, brakes + 0.2) * delta);
      side += clamp(lane - side, -delta * 5, delta * 5);
      boost = Math.max(0, boost - delta);
      if (over) return news;

      const stunned = stun > 0;
      stun = Math.max(0, stun - delta);
      if (stunned && !stun && !question && !race) held = crashed;
      crashed &&= !held;

      // What you ride into
      for (const item of items) {
        const long = item.kind === "train" ? TRAIN : 0;
        const light = item.kind === "light";
        if (item.gone || item.at + long <= before || item.at > at || Math.abs(side - item.lane) > 0.5) continue;
        if (!light && item.lane !== lane) continue; // changing tracks you jump: only what stands where you land is in the way
        item.gone = true;
        news.push({ kind: light ? "light" : "bump" });
        owed += light ? 0.5 : -4;
        if (!light) stun = Math.max(stun, long ? 0.9 : 0.5);
        else if (race && !stun) boost = Math.max(boost, 0.3);
      }

      if (!question && passed < gates && at >= wall(passed) - ASK) {
        question = next();
        chosen = false;
        news.push({ kind: "ask", question });
      } else if (question && at >= wall(passed)) {
        const { hint } = question.options[lane] ?? { hint: "" };
        if (hint === undefined) {
          const again = missed.delete(question.id) || Boolean(question.before);
          news.push({ kind: "right", question, lane, again });
          owed = Math.max(0, owed) + (again ? 18 : 12);
          boost = 2.2;
        } else {
          missed.add(question.id);
          news.push({ kind: "wrong", question, lane, hint });
          owed = Math.min(0, owed) - 11;
          stun = race ? 1.7 : 1.1;
          crashed = true;
        }
        question = undefined;
        passed++;
      }

      // Blot
      if (quiet) return at >= length - 0.3 ? [...news, end(true)] : news;
      const home = length - at < LAST - 25; // it doesn't come into the light of the station
      const paid = owed * (1 - Math.exp(-delta * 2.4));
      owed -= paid;
      gap = Math.min(FAR, gap + paid + (home ? 7 : -(0.36 + 0.5 * skill + 0.03 * passed) * (question ? 0.6 : 1)) * delta);
      if (!close && gap < 9) news.push({ kind: "near" });
      close = gap < (close ? 12 : 9);
      if (gap <= 1 && race) {
        [gap, owed, boost, stun] = [START_GAP, 0, 0, 1.7];
        news.push({ kind: "caught" });
      } else if (gap <= 1) news.push(end(false));
      else if (at >= length - 0.3) news.push(end(true));
      return news;
    },
  };

  function end(won: boolean): News {
    over = won ? "won" : "lost";
    question = undefined;
    return { kind: "over", won };
  }
}
