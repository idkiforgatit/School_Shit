// The paper plane fight, without any 3D. Pop the right answer and you get two paper balls, while the other one loses theirs.
// Pop a wrong one and they get one, so guessing doesn't pay. Five hits win. You are plane 0, your rival is plane 1.
// Against a friend (see match.ts) plane 1 is where you last heard it was, and pops, throws and hits count once both have heard them.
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

/** How to hold the stick to get to a point. */
function toward(p: Plane, to: Vec) {
  const flat = Math.hypot(to.x - p.x, to.z - p.z);
  const off = wrap(Math.atan2(p.x - to.x, p.z - to.z) - p.yaw);
  // Too near to turn into it: fly on first, or it would go round and round
  const turn = flat < 13 && Math.abs(off) > 0.9 ? 0 : clamp(-off * 2.4);
  return { turn, climb: clamp(Math.atan2(to.y - p.y, Math.max(6, flat)) * 1.5) };
}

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

/** `skill` is 0 to 1. `ground` is how high the roofs and trees are at a spot. */
export function createDuel(next: () => Question, skill: number, ground: (x: number, z: number) => number, start: Vec, match?: Match) {
  const plane = (side: number, ahead: number): Plane => ({
    x: start.x + side, y: start.y, z: start.z - ahead, yaw: 0, pitch: 0.35, turning: 0, speed: 12, balls: 0, hits: 0, dazed: 0, safe: 0, wait: 0,
  });
  const [left, right] = [plane(-1, 0), match ? plane(3, 0) : plane(7, 5)];
  const planes = match?.side ? ([right, left] as const) : ([left, right] as const);
  let shots: Shot[] = [];
  let balloons: Balloon[] = [];
  let question: Question | undefined;
  let pause = 0.9; // seconds until the next question
  let slow = 0; // seconds that time still goes slowly, so that you can read what went wrong
  let over = false;
  let time = 0;
  let pick: Balloon | undefined; // what your rival thinks is right
  let think = 0;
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
    think = 6.4 - 4.2 * skill + question.ask.length * 0.02;
    pick = undefined;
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

  function ahead(): Row {
    // In front of you, wherever there is room for it
    const you = planes[0];
    let mid = { x: MIDDLE.x, z: MIDDLE.z };
    for (const [off, long] of [[0, 40], [0, 30], [0.4, 38], [-0.4, 38], [0.9, 38], [-0.9, 38], [1.6, 34], [-1.6, 34], [2.4, 34], [-2.4, 34]]) {
      const spot = { x: you.x - Math.sin(you.yaw + off) * long, z: you.z - Math.cos(you.yaw + off) * long };
      if (Math.hypot(spot.x - MIDDLE.x, spot.z - MIDDLE.z) > REACH - 8) continue;
      mid = spot;
      break;
    }
    const way = Math.atan2(you.x - mid.x, you.z - mid.z);
    const high = clamp(you.y + Math.sin(you.pitch) * 14, 12, 30); // where your nose points
    return { ...mid, high, way };
  }

  function rival(delta: number): Hands {
    const [you, me] = planes;
    const aim = aimAt(me, you);
    think -= delta;
    if (question && !pick && think < 0) {
      const left = balloons.filter((b) => !b.gone);
      const wrong = left.filter((b) => b.hint);
      pick = wrong.length && Math.random() > 0.72 + 0.24 * skill ? wrong[0] : left.find((b) => !b.hint);
    }
    // Doesn't fly as tightly as you can, and swerves when you are after it
    const chased = you.balls > 0 && far(me, you) < 40 && aimAt(you, me) !== undefined;
    const swerve = chased ? Math.sin(time * 2.1) * (0.35 + 0.5 * skill) : 0;
    const goal: Vec = me.balls ? you : (pick ?? (balloons.length ? { ...balloons[1], y: balloons[1].y + 6 } : { ...MIDDLE, y: 22 }));
    const { turn, climb } = toward(me, goal);
    const deft = 0.62 + 0.3 * skill;
    return { turn: clamp(turn * deft + swerve), climb: climb * deft, fire: aim !== undefined && !you.safe && far(me, you) < 20 + 22 * skill };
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
    const last = match!.last();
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

  function shoot(by: number, news: News[]) {
    const [me, other] = [planes[by], planes[1 - by]];
    if (me.balls - flying < 1 || me.wait || me.dazed) return;
    me.wait = 0.45;
    const aim = aimAt(me, other);
    if (match) {
      flying++;
      match.say(ACT.throw, Number(Boolean(aim)));
    } else me.balls--;
    launch(by, aim, news);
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
      // Wrong: you stall, and time slows down so that you can read why. A friend's time can't, so there you tumble
      slipped[by] = true;
      other.balls = Math.min(2, other.balls + 1);
      if (!by || !match) p.speed = 7;
      if (by || match) {
        pick = undefined;
        think = 1.5;
        p.dazed = 1.2;
      } else slow = Math.min(4.2, 1.6 + hit.hint.length * 0.035);
      return;
    }
    if (!slipped[by]) [p.balls, other.balls] = [2, 0];
    end();
    pause = by || match ? 2.6 : 1.5;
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
      if (over || !match) return;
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
    get slow() {
      return slow > 0;
    },
    get over() {
      return over;
    },
    /** Moves everything on and tells what happened. */
    tick(delta: number, hands: Hands): News[] {
      const news = heard.splice(0);
      if (match && match.now() < match.start) return news;
      if (slow > 0) {
        slow -= delta;
        delta *= 0.18;
      }
      time += delta;
      const both = over ? [{ turn: 0.5, climb: 0.2, fire: false }, { turn: 0.5, climb: 0, fire: false }] : [hands, match ? { turn: 0, climb: 0, fire: false } : rival(delta)];
      planes.forEach((p, i) => {
        if (i && match && !over) return drift(p, delta);
        fly(p, delta, both[i]);
        if (both[i].fire) shoot(i, news);
      });

      if (!question && !over && !calling && !match?.side && (pause -= delta) < 0) {
        if (match) {
          const { x, z, high, way } = between();
          calling = true;
          match.say(ACT.ask, x, z, high, way);
        } else ask(news, ahead());
      }
      for (const [by, p] of planes.entries()) {
        if (by && match) continue; // they say so themselves
        const hit = question && !p.dazed ? balloons.find((b) => !b.gone && far(b, p) < POP) : undefined;
        if (!hit) continue;
        if (match) {
          hit.gone = true;
          match.say(ACT.pop, asks, balloons.indexOf(hit));
        } else pop(by, hit, news);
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
          if (!match) hitBy(s.by, news);
          else if (s.by) {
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
