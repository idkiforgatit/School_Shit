// The rail chase, without any 3D. Three tracks side by side, Blot behind you, and walls with three arches, an answer over each.
// The right arch boosts you, behind a wrong one you crash and Blot catches up. Between the walls some tracks are blocked.
import type { Question } from "./questions";

/** Metres from the start. A "block" shuts its track, a "light" is there to collect. */
export type Item = { at: number; lane: 0 | 1 | 2; kind: "block" | "light"; gone?: boolean };
export type News =
  | { kind: "ask"; question: Question }
  | { kind: "right"; question: Question; lane: number; again: boolean }
  | { kind: "wrong"; question: Question; lane: number; hint: string }
  | { kind: "bump" }
  | { kind: "light" }
  | { kind: "near" } // Blot is right behind you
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

const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

/** How long you get for a question, in seconds. Who is sure can go faster. */
const reading = ({ ask, options }: Question) => 10 + 0.09 * (ask.length + options.reduce((sum, o) => sum + o.text.length, 0));

/** What lies on the tracks between the walls: every row leaves at least one free. */
function strew(gates: number, length: number): Item[] {
  const any = () => Math.floor(Math.random() * 3) as Item["lane"];
  const items: Item[] = [];
  const stretches = gates ? Array.from({ length: gates }, (_, i) => FIRST + i * (OPEN + ASK) + (i ? 62 : 16)) : Array.from({ length: Math.floor((length - 160) / 60) }, (_, i) => 60 + i * 60);
  for (const [i, from] of stretches.entries()) {
    let open = any();
    for (let row = 0; row < (gates && i ? 3 : 2); row++) {
      const at = from + row * 19;
      const blocked = gates ? ([0, 1, 2] as const).filter((lane) => lane !== open && (i > 2 || lane !== (open + 1 + (row % 2)) % 3)) : [];
      for (const lane of blocked) items.push({ at, lane, kind: "block" });
      for (const off of [-5, -2, 1]) items.push({ at: at + off, lane: open, kind: "light" });
      open = ((open + 1 + Math.floor(Math.random() * 2)) % 3) as Item["lane"];
    }
  }
  return items;
}

/** `skill`, 0 to 1, is how good Blot is. A `quiet` ride has no Blot and no questions. */
export function createRail({ next, skill, quiet = false }: { next: () => Question; skill: number; quiet?: boolean }) {
  const gates = quiet ? 0 : GATES;
  const length = quiet ? QUIET : FIRST + gates * (OPEN + ASK) + LAST;
  const wall = (i: number) => FIRST + i * (OPEN + ASK) + OPEN + ASK;
  const items = strew(gates, length);
  const missed = new Set<string>();
  let lane = 0; // the one you are on, or hop to
  let side = 0; // where the cart is: 0 to 2
  let at = 0;
  let speed = 0;
  let gap = START_GAP;
  let owed = 0; // metres that Blot is about to lose, or win
  let boost = 0; // seconds
  let stun = 0;
  let passed = 0;
  let question: Question | undefined;
  let held = false; // you read what was wrong
  let over: "won" | "lost" | undefined;
  let close = false;
  let crashed = false; // after it you read why

  return {
    length,
    items,
    /** How far the nth wall is from the start. */
    wall,
    /** Goes to the next track, or to one of the three. */
    steer(by: -1 | 1) {
      this.take(lane + by);
    },
    take(to: number) {
      if (!over && !held && !(question && wall(passed) - at < LOCK)) lane = clamp(to, 0, 2);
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
        : stun > 0 ? 4.5
        : boost > 0 ? FAST
        : question ? (go ? FAST : clamp((ASK / reading(question)) * (passed ? 1 : 0.85), 5.5, CRUISE))
        : CRUISE;
      const brakes = Math.sqrt(Math.max(0, 14 * (length - at))); // rolls out at the station
      speed += (Math.min(wanted, brakes) - speed) * (1 - Math.exp(-delta * (stun > 0 ? 9 : 3.2)));
      at = Math.min(length, at + Math.min(speed, brakes + 0.2) * delta);
      side += clamp(lane - side, -delta * 5, delta * 5);
      boost = Math.max(0, boost - delta);
      if (over) return news;

      const stunned = stun > 0;
      stun = Math.max(0, stun - delta);
      if (stunned && !stun && !question) held = Boolean(crashed);
      crashed &&= !held;

      // What you ride into
      for (const item of items) {
        if (item.gone || item.at <= before || item.at > at || Math.abs(side - item.lane) > 0.5) continue;
        item.gone = true;
        news.push({ kind: item.kind === "light" ? "light" : "bump" });
        owed += item.kind === "light" ? 0.5 : -4;
        if (item.kind === "block") stun = Math.max(stun, 0.5);
      }

      if (!question && passed < gates && at >= wall(passed) - ASK) {
        question = next();
        news.push({ kind: "ask", question });
      } else if (question && at >= wall(passed)) {
        const { hint } = question.options[lane] ?? { hint: "" };
        if (hint === undefined) {
          const again = missed.delete(question.id);
          news.push({ kind: "right", question, lane, again });
          owed = Math.max(0, owed) + (again ? 18 : 12);
          boost = 2.2;
        } else {
          missed.add(question.id);
          news.push({ kind: "wrong", question, lane, hint });
          owed = Math.min(0, owed) - 11;
          stun = 1.1;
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
      if (gap <= 1) news.push(end(false));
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
