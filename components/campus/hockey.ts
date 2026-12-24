// Air hockey, without any 3D. After every goal there is a question: get yours right and it counts, get it right after your rival's and that one doesn't.
// You are 0 and play from +z, your rival is 1. Metres, from the middle of the field.
import { HOCKEY } from "./plan";
import type { Question } from "./questions";

type Spot = { x: number; z: number };
type Moving = Spot & { vx: number; vz: number };
export type News =
  | { kind: "hit"; hard: number }
  | { kind: "goal"; by: number; question: Question }
  | { kind: "right"; by: number; question: Question }
  | { kind: "wrong"; by: number; question: Question; hint: string }
  | { kind: "over"; won: boolean };
export type Hockey = ReturnType<typeof createHockey>;

export const POINTS = 5;
export const GOAL = 0.52; // how wide
const PUCK = 0.036; // radius
const MALLET = 0.052;
const [W, L] = [HOCKEY.wide / 2, HOCKEY.long / 2];
const TOP = 3.4; // metres a second, for the puck
const HAND = 4; // and for your mallet
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

export function createHockey(next: () => Question, skill: number) {
  const puck: Moving = { x: 0, z: 0.3, vx: 0, vz: 0 };
  const mallets: [Moving, Moving] = [{ x: 0, z: L * 0.7, vx: 0, vz: 0 }, { x: 0, z: -L * 0.7, vx: 0, vz: 0 }];
  const score: [number, number] = [0, 0];
  let asking: { question: Question; by: number } | undefined;
  let held = false; // you read what was wrong
  let over = false;
  let slip = 0; // how far off your rival aims now
  let still = 0; // seconds the puck has been lying about

  /** The puck lies in front of `who`. */
  function serve(who: number) {
    Object.assign(puck, { x: (Math.random() - 0.5) * 0.3, z: who ? -0.3 : 0.3, vx: 0, vz: 0 });
    still = 0;
    Object.assign(mallets[1], { x: 0, z: -L * 0.7 });
  }

  /** Moves a mallet towards a spot in its own half. */
  function move(who: number, to: Spot, fast: number, delta: number) {
    const m = mallets[who];
    const x = clamp(to.x, -W + MALLET, W - MALLET);
    const z = who ? clamp(to.z, -L + MALLET, -MALLET) : clamp(to.z, MALLET, L - MALLET);
    const far = Math.hypot(x - m.x, z - m.z);
    const part = far > fast * delta ? (fast * delta) / far : 1;
    [m.vx, m.vz] = [((x - m.x) * part) / delta, ((z - m.z) * part) / delta];
    m.x += (x - m.x) * part;
    m.z += (z - m.z) * part;
  }

  /** How good your rival plays. Even the best one leaves gaps. */
  const hand = 0.15 + 0.45 * skill;

  /** What your rival does: waits before its goal, and strikes when the puck comes over. */
  function rival(delta: number) {
    const m = mallets[1];
    const fast = 0.8 + 1.5 * hand;
    const comes = puck.z < -0.02;
    if (comes && puck.z > m.z && Math.hypot(puck.vx, puck.vz) < 1.2 + hand) move(1, { x: puck.x + slip, z: puck.z }, fast, delta);
    else if (comes && puck.z <= m.z) move(1, { x: puck.x + (puck.x > 0 ? -0.2 : 0.2), z: -L }, fast, delta); // round it, back to the goal
    else move(1, { x: clamp((puck.vz < 0 ? puck.x : puck.x * 0.4) + slip, -GOAL / 2, GOAL / 2), z: -L * 0.8 }, 0.28 + 0.75 * hand, delta);
  }

  function step(delta: number, news: News[]) {
    puck.x += puck.vx * delta;
    puck.z += puck.vz * delta;
    const drag = Math.exp(-delta * 0.3);
    puck.vx *= drag;
    puck.vz *= drag;
    for (const m of mallets) {
      const [dx, dz] = [puck.x - m.x, puck.z - m.z];
      const far = Math.hypot(dx, dz) || 0.001;
      if (far >= PUCK + MALLET) continue;
      const [nx, nz] = [dx / far, dz / far];
      const into = (puck.vx - m.vx) * nx + (puck.vz - m.vz) * nz;
      if (into < 0) {
        puck.vx -= 1.8 * into * nx;
        puck.vz -= 1.8 * into * nz;
        news.push({ kind: "hit", hard: Math.min(1, -into / 3) });
        slip = (Math.random() - 0.5) * 0.22 * (1.2 - hand);
      }
      puck.x = m.x + nx * (PUCK + MALLET);
      puck.z = m.z + nz * (PUCK + MALLET);
      const [x, z] = [clamp(puck.x, -W + PUCK, W - PUCK), clamp(puck.z, -L + PUCK, L - PUCK)];
      // Squeezed against the edge the mallet gives way
      m.x += x - puck.x;
      m.z += z - puck.z;
      [puck.x, puck.z] = [x, z];
    }
    const pace = Math.hypot(puck.vx, puck.vz);
    if (pace > TOP) {
      puck.vx *= TOP / pace;
      puck.vz *= TOP / pace;
    }
    if (Math.abs(puck.x) > W - PUCK) {
      puck.x = Math.sign(puck.x) * (W - PUCK);
      if (puck.x * puck.vx > 0) puck.vx *= -0.9;
    }
    if (Math.abs(puck.z) > L - PUCK && Math.abs(puck.x) > GOAL / 2 - PUCK) {
      puck.z = Math.sign(puck.z) * (L - PUCK);
      if (puck.z * puck.vz > 0) puck.vz *= -0.9;
    }
  }

  return {
    puck,
    mallets,
    score,
    get asking() { return asking; },
    get held() { return held; },
    get over() { return over; },
    /** One try. */
    answer(i: number): News[] {
      if (!asking || over) return [];
      const { question, by } = asking;
      const { hint } = question.options[i];
      asking = undefined;
      const right = hint === undefined;
      if (right !== Boolean(by)) score[by]++; // yours when you are right, your rival's when you aren't
      held = !right;
      const news: News[] = [right ? { kind: "right", by, question } : { kind: "wrong", by, question, hint }];
      serve(by ? 0 : 1);
      if (score[by] >= POINTS) {
        over = true;
        news.push({ kind: "over", won: !by });
      }
      return news;
    },
    /** On with it, after reading what was wrong. */
    leave: () => void (held = false),
    /** `to` is where your hand is. */
    tick(delta: number, to: Spot): News[] {
      const news: News[] = [];
      if (asking || held || over) return news;
      // Hands and puck in the same small steps, or a quick hand jumps over the puck on a slow phone
      for (let i = 0; i < 4 && Math.abs(puck.z) < L + PUCK; i++) {
        move(0, to, HAND, delta / 4);
        rival(delta / 4);
        step(delta / 4, news);
      }
      still = Math.hypot(puck.vx, puck.vz) < 0.05 ? still + delta : 0;
      if (still > (puck.z > 0.09 ? 9 : 2.5)) serve(puck.z > 0 ? 0 : 1); // on the line or in a corner, where nobody gets it
      if (Math.abs(puck.z) >= L + PUCK) {
        asking = { by: puck.z < 0 ? 0 : 1, question: next() };
        news.push({ kind: "goal", ...asking });
      }
      return news;
    },
  };
}
