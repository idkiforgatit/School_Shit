// The paper plane fight, without any 3D. Pop the right answer and you get two paper balls, while the other one loses theirs.
// Pop a wrong one and they get one, so guessing doesn't pay. Five hits win. You are plane 0, your rival is plane 1.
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
  | { kind: "hit"; by: number; at: Vec; over: boolean };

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
export function createDuel(next: () => Question, skill: number, ground: (x: number, z: number) => number, start: Vec) {
  const plane = (side: number, ahead: number): Plane => ({
    x: start.x + side, y: start.y, z: start.z - ahead, yaw: 0, pitch: 0.35, turning: 0, speed: 12, balls: 0, hits: 0, dazed: 0, safe: 0, wait: 0,
  });
  const planes = [plane(-1, 0), plane(7, 5)] as const;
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

  function ask(news: News[]) {
    question = next();
    slipped = [false, false];
    news.push({ kind: "ask", question });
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
    balloons = question.options.map(({ text, hint }, i) => {
      const [x, z] = [mid.x + Math.cos(way) * (i - 1) * 10, mid.z - Math.sin(way) * (i - 1) * 10]; // a phone held upright sees all three
      return { x, z, y: Math.max(high + [-1, 3, 0.5][i], ground(x, z) + 5), text, hint, gone: false };
    });
    think = 6.4 - 4.2 * skill + question.ask.length * 0.02;
    pick = undefined;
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

  function shoot(by: number, news: News[]) {
    const [me, other] = [planes[by], planes[1 - by]];
    if (!me.balls || me.wait || me.dazed) return;
    me.balls--;
    me.wait = 0.45;
    const aim = aimAt(me, other);
    const way = nose(me);
    const to = aim ?? { x: me.x + way.x, y: me.y + way.y, z: me.z + way.z };
    const k = BALL_SPEED / Math.max(0.01, far(me, to));
    shots.push({ x: me.x, y: me.y, z: me.z, vx: (to.x - me.x) * k, vy: (to.y - me.y) * k, vz: (to.z - me.z) * k, by, age: 0, sure: Boolean(aim) });
    news.push({ kind: "throw", by });
  }

  return {
    planes,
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
      const news: News[] = [];
      if (slow > 0) {
        slow -= delta;
        delta *= 0.18;
      }
      time += delta;
      const both = over ? [{ turn: 0.5, climb: 0.2, fire: false }, { turn: 0.5, climb: 0, fire: false }] : [hands, rival(delta)];
      planes.forEach((p, i) => {
        fly(p, delta, both[i]);
        if (both[i].fire) shoot(i, news);
      });

      if (!question && !over && (pause -= delta) < 0) ask(news);
      for (const [by, p] of planes.entries()) {
        const hit = question && !p.dazed ? balloons.find((b) => !b.gone && far(b, p) < POP) : undefined;
        if (!hit || !question) continue;
        hit.gone = true;
        news.push({ kind: "pop", by, at: hit, question, hint: hit.hint });
        if (hit.hint) {
          // Wrong: you stall, and time slows down so that you can read why
          p.speed = 7;
          slipped[by] = true;
          planes[1 - by].balls = Math.min(2, planes[1 - by].balls + 1);
          if (by) {
            pick = undefined;
            think = 1.5;
            p.dazed = 1.2;
          } else slow = Math.min(4.2, 1.6 + hit.hint.length * 0.035);
          continue;
        }
        if (!slipped[by]) [p.balls, planes[1 - by].balls] = [2, 0];
        question = undefined;
        balloons = [];
        pause = by ? 2.6 : 1.5;
      }

      shots = shots.filter((s) => {
        const [me, other] = [planes[s.by], planes[1 - s.by]];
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
          me.hits++;
          me.balls = 0;
          Object.assign(other, { dazed: 1.5, safe: 3.5, balls: 0 });
          over = me.hits >= HITS;
          if (over) {
            question = undefined;
            balloons = [];
          }
          news.push({ kind: "hit", by: s.by, at: { x: other.x, y: other.y, z: other.z }, over });
          return false;
        }
        return s.age < 1.5 && s.y > ground(s.x, s.z);
      });
      return news;
    },
  };
}
export type Duel = ReturnType<typeof createDuel>;
