// The paper plane fight, without any 3D. Pop the right answer and you get two paper balls, while the other one loses theirs.
// Pop a wrong one and they get one, so guessing doesn't pay. Five hits win. You are plane 0, your friend is plane 1:
// where you last heard it was (see match.ts). Pops, throws and hits count once both have heard them.
import { ACT, type Match } from "./match";
import type { Question } from "./questions";

type Vec = { x: number; y: number; z: number };
/** `yaw` 0 flies to -z and grows anticlockwise, `pitch` is up, `turning` is -1 (left) to 1. */
export type Plane = Vec & { yaw: number; pitch: number; turning: number; speed: number; balls: number; hits: number; dazed: number; safe: number; wait: number };
export type Shot = Vec & { vx: number; vy: number; vz: number; by: number; age: number; sure: boolean };
export type Balloon = Vec & { text: string; hint?: string; gone: boolean };
/** What the pilot does: -1 to 1 each. */
export type Hands = { turn: number; climb: number; fire: boolean };
export type News =
  | { kind: "ask"; question: Question }
  | { kind: "pop"; by: number; at: Vec; question: Question; hint?: string }
  | { kind: "throw"; by: number }
  | { kind: "hit"; by: number; at: Vec; over: boolean }
  /** Your friend is gone. */
  | { kind: "left" };

export const MIDDLE = { x: 4, z: -12 };
export const HITS = 5;
const REACH = 54; // metres from the middle where planes start to turn back
const CEILING = 44;
const CRUISE = 15;
const TURN = 1.7; // radians a second
const BALL_SPEED = 46;
const CONE = 0.4; // how far off your nose the other one may be, in radians
const RANGE = 52;
const POP = 3; // how near you have to get to a balloon

const clamp = (v: number, low = -1, high = 1) => Math.max(low, Math.min(high, v));
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const far = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const nose = ({ yaw, pitch }: Plane): Vec => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });

/** Where to aim so that the ball and the other plane get there together, or nothing when they are out of reach. */
export function aimAt(p: Plane, other: Plane): Vec | undefined {
  const time = far(p, other) / BALL_SPEED;
  const ahead = nose(other);
  const to = { x: other.x + ahead.x * other.speed * time, y: other.y + ahead.y * other.speed * time, z: other.z + ahead.z * other.speed * time };
  const long = far(p, to);
  const way = nose(p);
  const straight = ((to.x - p.x) * way.x + (to.y - p.y) * way.y + (to.z - p.z) * way.z) / Math.max(0.01, long);
  return long < RANGE && straight > Math.cos(CONE) ? to : undefined;
}

/** `ground` is how high the roofs and trees are at a spot. */
export function createDuel(next: () => Question, ground: (x: number, z: number) => number, start: Vec, match: Match) {
  const plane = (side: number): Plane => ({
    x: start.x + side, y: start.y, z: start.z, yaw: 0, pitch: 0.35, turning: 0, speed: 12, balls: 0, hits: 0, dazed: 0, safe: 0, wait: 0,
  });
  const [left, right] = [plane(-1), plane(3)];
  const planes = match.side ? ([right, left] as const) : ([left, right] as const);
  let shots: Shot[] = [];
  let balloons: Balloon[] = [];
  let question: Question | undefined;
  let pause = 0.9; // seconds until the next question
  let over = false;
  let slipped = [false, false]; // who popped a wrong one: the right one gives them nothing any more
  const heard: News[] = []; // what your friend and you said, for the next tick to tell
  let asks = 0;
  let popped = new Set<number>(); // the balloons that both know are gone
  let calling = false; // you have said where the next balloons are
  let flying = 0; // balls you threw that nobody has heard of yet

  type Row = { x: number; z: number; high: number; way: number };
  function ask(news: News[], { x: midX, z: midZ, high, way }: Row) {
    question = next();
    slipped = [false, false];
    popped = new Set();
    asks++;
    news.push({ kind: "ask", question });
    balloons = question.options.map(({ text, hint }, i) => {
      const [x, z] = [midX + Math.cos(way) * (i - 1) * 10, midZ - Math.sin(way) * (i - 1) * 10]; // a phone held upright sees all three
      return { x, z, y: Math.max(high + [-1, 3, 0.5][i], ground(x, z) + 5), text, hint, gone: false };
    });
  }

  /** A spot that is as far for your friend as for you, turning round included. */
  function between(): Row {
    const takes = (p: Plane, x: number, z: number) => Math.hypot(x - p.x, z - p.z) / CRUISE + Math.abs(wrap(Math.atan2(p.x - x, p.z - z) - p.yaw)) / TURN;
    let best = { x: MIDDLE.x, z: MIDDLE.z, bad: Infinity };
    for (let i = 0; i < 80; i++) {
      const [a, r] = [Math.random() * Math.PI * 2, Math.sqrt(Math.random()) * (REACH - 10)];
      const [x, z] = [MIDDLE.x + Math.sin(a) * r, MIDDLE.z + Math.cos(a) * r];
      if (planes.some((p) => Math.hypot(x - p.x, z - p.z) < 24)) continue;
      const [one, two] = planes.map((p) => takes(p, x, z));
      const bad = Math.abs(one - two) * 3 + Math.max(one, two);
      if (bad < best.bad) best = { x, z, bad };
    }
    const { x, z } = best;
    return { x, z, high: clamp((planes[0].y + planes[1].y) / 2 + 3, 12, 30), way: Math.atan2((planes[0].x + planes[1].x) / 2 - x, (planes[0].z + planes[1].z) / 2 - z) };
  }

  function fly(p: Plane, delta: number, { turn, climb }: Hands) {
    for (const timer of ["dazed", "safe", "wait"] as const) p[timer] = Math.max(0, p[timer] - delta);
    if (p.dazed) [turn, climb] = [0, -0.25];
    // Nobody leaves the town: near the edge the plane turns back by itself
    const out = clamp((Math.hypot(p.x - MIDDLE.x, p.z - MIDDLE.z) - REACH) / 7, 0, 1);
    if (out) turn += (clamp(-wrap(Math.atan2(p.x - MIDDLE.x, p.z - MIDDLE.z) - p.yaw) * 2) - turn) * out;
    // Nor hits a roof: it pulls up in time
    const way = nose(p);
    const roof = Math.max(...[0, 0.35, 0.7, 1.1].map((t) => ground(p.x + way.x * p.speed * t, p.z + way.z * p.speed * t))) + 2.2;
    if (p.y < roof + 3) climb = Math.max(climb, clamp((roof + 1.2 - p.y) * 0.45));
    climb = Math.min(climb, clamp((CEILING - p.y) * 0.25));
    // And right in front of a wall as steeply as it has to. Not sooner, or nobody would get to a balloon that hangs there
    const wall = Math.max(...[0.1, 0.25, 0.45, 0.7, 1].map((t) => Math.atan2(ground(p.x - Math.sin(p.yaw) * p.speed * t, p.z - Math.cos(p.yaw) * p.speed * t) + 1.5 - p.y, p.speed * t)));
    const steep = wall > 0.6 ? Math.min(1.3, wall) : -9;

    p.turning += (turn - p.turning) * (1 - Math.exp(-delta * 5));
    p.yaw = wrap(p.yaw - p.turning * TURN * delta);
    p.pitch += (Math.max(climb * 0.85, steep) - p.pitch) * (1 - Math.exp(-delta * (steep > p.pitch ? 9 : 3)));
    p.speed = clamp(p.speed + ((CRUISE - p.speed) * 0.6 - 8.5 * Math.sin(p.pitch)) * delta, p.dazed ? 5 : 9, 26);
    const to = nose(p);
    // Walls are solid. Whoever comes too low slides along them, and up
    const low = ground(p.x, p.z) + 1;
    const free = (x: number, z: number) => ground(x, z) + 1 <= Math.max(p.y, low);
    const [x, z] = [p.x + to.x * p.speed * delta, p.z + to.z * p.speed * delta];
    const straight = free(x, z);
    if (straight || free(x, p.z)) p.x = x;
    if (straight || (p.x !== x && free(p.x, z))) p.z = z;
    p.y = Math.max(p.y + (straight ? to.y : 1) * p.speed * delta, Math.min(low, p.y + (low - p.y) * (1 - Math.exp(-delta * 8))));
  }

  /** Your friend's plane: where you last heard it was, and where that must be by now. */
  function drift(p: Plane, delta: number) {
    for (const timer of ["dazed", "safe"] as const) p[timer] = Math.max(0, p[timer] - delta);
    const last = match.last();
    if (!last || last.more.length < 7) return;
    const [x, y, z, yaw, pitch, turning, speed] = last.more;
    const t = Math.min(last.ago, 0.7);
    const on = nose({ ...p, yaw: yaw - (turning * TURN * t) / 2, pitch });
    const k = 1 - Math.exp(-delta * 7);
    Object.assign(p, { turning, pitch: p.pitch + (pitch - p.pitch) * k, speed });
    p.yaw = wrap(p.yaw - turning * TURN * delta);
    p.yaw = wrap(p.yaw + wrap(yaw - turning * TURN * t - p.yaw) * k);
    const way = nose(p);
    for (const [axis, from] of [["x", x], ["y", y], ["z", z]] as const) {
      p[axis] += way[axis] * speed * delta;
      p[axis] += (from + on[axis] * speed * t - p[axis]) * k;
    }
  }

  function shoot(news: News[]) {
    const [me, other] = planes;
    if (me.balls - flying < 1 || me.wait || me.dazed) return;
    me.wait = 0.45;
    const aim = aimAt(me, other);
    flying++;
    match.say(ACT.throw, Number(Boolean(aim)));
    launch(0, aim, news);
  }

  function launch(by: number, aim: Vec | undefined, news: News[]) {
    const me = planes[by];
    const way = nose(me);
    const to = aim ?? { x: me.x + way.x, y: me.y + way.y, z: me.z + way.z };
    const k = BALL_SPEED / Math.max(0.01, far(me, to));
    shots.push({ x: me.x, y: me.y, z: me.z, vx: (to.x - me.x) * k, vy: (to.y - me.y) * k, vz: (to.z - me.z) * k, by, age: 0, sure: Boolean(aim) });
    news.push({ kind: "throw", by });
  }

  function pop(by: number, hit: Balloon, news: News[]) {
    const [p, other] = [planes[by], planes[1 - by]];
    hit.gone = true;
    news.push({ kind: "pop", by, at: hit, question: question!, hint: hit.hint });
    if (hit.hint) {
      // Wrong: you stall and tumble
      slipped[by] = true;
      other.balls = Math.min(2, other.balls + 1);
      if (!by) p.speed = 7;
      p.dazed = 1.2;
      return;
    }
    if (!slipped[by]) [p.balls, other.balls] = [2, 0];
    end();
    pause = 2.6;
  }

  function end() {
    question = undefined;
    balloons = [];
  }

  function hitBy(by: number, news: News[]) {
    const [me, other] = [planes[by], planes[1 - by]];
    me.hits++;
    me.balls = 0;
    Object.assign(other, { dazed: 1.5, safe: 3.5, balls: 0 });
    over = me.hits >= HITS;
    if (over) end();
    news.push({ kind: "hit", by, at: { x: other.x, y: other.y, z: other.z }, over });
  }

  return {
    planes,
    /** Your plane, for your friend. */
    get more() {
      const { x, y, z, yaw, pitch, turning, speed } = planes[0];
      return [x, y, z, yaw, pitch, turning, speed];
    },
    /** What your friend said, or you. It counts now. */
    hear(by: number, _at: number, [what, a = 0, b = 0, c = 0, d = 0]: number[]) {
      if (over) return;
      if (what === ACT.ask && by === match.side && !question) {
        calling = false;
        ask(heard, { x: a, z: b, high: c, way: d });
      } else if (what === ACT.pop && question && a === asks && balloons[b] && !popped.has(b)) {
        popped.add(b);
        pop(by, balloons[b], heard);
      } else if (what === ACT.throw) {
        if (!by) flying--;
        if (!planes[by].balls) return;
        planes[by].balls--;
        if (by) launch(1, a ? (aimAt(planes[1], planes[0]) ?? planes[0]) : undefined, heard);
      } else if (what === ACT.hit) hitBy(1 - by, heard); // who was hit says so
    },
    quit() {
      if (over) return;
      over = true;
      end();
      heard.push({ kind: "left" });
    },
    get shots() {
      return shots;
    },
    get balloons() {
      return balloons;
    },
    get over() {
      return over;
    },
    /** Moves everything on and tells what happened. */
    tick(delta: number, hands: Hands): News[] {
      const news = heard.splice(0);
      if (match.now() < match.start) return news;
      const [you, friend] = planes;
      fly(you, delta, over ? { turn: 0.5, climb: 0.2, fire: false } : hands);
      if (over) fly(friend, delta, { turn: 0.5, climb: 0, fire: false });
      else drift(friend, delta);
      if (hands.fire && !over) shoot(news);

      if (!question && !over && !calling && !match.side && (pause -= delta) < 0) {
        const { x, z, high, way } = between();
        calling = true;
        match.say(ACT.ask, x, z, high, way);
      }
      // What your friend pops they say themselves
      const hit = question && !you.dazed ? balloons.find((b) => !b.gone && far(b, you) < POP) : undefined;
      if (hit) {
        hit.gone = true;
        match.say(ACT.pop, asks, balloons.indexOf(hit));
      }

      shots = shots.filter((s) => {
        const other = planes[1 - s.by];
        s.age += delta;
        if (s.sure && far(s, other) > 3) {
          // It bends a little towards the other one, so only a sharp turn gets you out
          const [k, left] = [Math.min(1, delta * 1.8), far(s, other)];
          s.vx += (((other.x - s.x) / left) * BALL_SPEED - s.vx) * k;
          s.vy += (((other.y - s.y) / left) * BALL_SPEED - s.vy) * k;
          s.vz += (((other.z - s.z) / left) * BALL_SPEED - s.vz) * k;
        }
        const steps = Math.ceil((BALL_SPEED * delta) / 1.5);
        for (let i = 0; i < steps; i++) {
          s.x += (s.vx * delta) / steps;
          s.y += (s.vy * delta) / steps;
          s.z += (s.vz * delta) / steps;
          if (other.safe || over || far(s, other) > 1.9) continue;
          if (s.by) {
            Object.assign(other, { dazed: 1.5, safe: 3.5 }); // you feel it at once, it counts when both have heard
            match.say(ACT.hit);
          }
          return false;
        }
        return s.age < 1.5 && s.y > ground(s.x, s.z);
      });
      return news;
    },
  };
}
export type Duel = ReturnType<typeof createDuel>;
