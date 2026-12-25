// Air hockey, without any 3D. After every goal there is a question: get yours right and it counts, get it right after your rival's and that one doesn't.
// You are 0 and play from +z, your rival is 1. Metres, from the middle of the field.
// Against a friend (see match.ts) both get the question, and the first right answer decides. The puck belongs to whose half it is in: only there it is hit,
// and the other one sees where it must be by now. So your own hand is never late.
import { ACT, type Match } from "./match";
import { HOCKEY } from "./plan";
import type { Question } from "./questions";

type Spot = { x: number; z: number };
type Moving = Spot & { vx: number; vz: number };
export type News =
  | { kind: "hit"; hard: number }
  | { kind: "goal"; by: number; question: Question }
  | { kind: "right"; by: number; question: Question }
  | { kind: "wrong"; by: number; question: Question; hint: string }
  | { kind: "over"; won: boolean }
  /** Against a friend: `by` scored, and `who` decided it. Nobody did when the time was up. */
  | { kind: "settled"; by: number; who?: number; counts: boolean; question: Question; hint?: string }
  /** `who` was wrong, and the other one still has a try. */
  | { kind: "missed"; who: number; question: Question; hint: string }
  | { kind: "serve" }
  | { kind: "left" };
export type Hockey = ReturnType<typeof createHockey>;

export const POINTS = 5;
export const DUO = 3; // against a friend, who also knocks goals out by being right
export const GOAL = 0.52; // how wide
const PUCK = 0.036; // radius
const MALLET = 0.052;
const [W, L] = [HOCKEY.wide / 2, HOCKEY.long / 2];
const TOP = 3.4; // metres a second, for the puck
const HAND = 4; // and for your mallet
const THINK = 25_000; // ms for a question against a friend
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

export function createHockey(next: () => Question, skill: number, match?: Match) {
  const puck: Moving = { x: 0, z: 0.3, vx: 0, vz: 0 };
  const mallets: [Moving, Moving] = [{ x: 0, z: L * 0.7, vx: 0, vz: 0 }, { x: 0, z: -L * 0.7, vx: 0, vz: 0 }];
  const score: [number, number] = [0, 0];
  let asking: { question: Question; by: number } | undefined;
  let held = false; // you read what was wrong
  let over = false;
  let slip = 0; // how far off your rival aims now
  let still = 0; // seconds the puck has been lying about

  /** The puck lies in front of `who`, when you play the computer. */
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

  function slide(p: Moving, delta: number) {
    p.x += p.vx * delta;
    p.z += p.vz * delta;
    const drag = Math.exp(-delta * 0.3);
    p.vx *= drag;
    p.vz *= drag;
  }

  /** Off the edges, but not where the goals are. */
  function bounce(p: Moving) {
    if (Math.abs(p.x) > W - PUCK) {
      p.x = Math.sign(p.x) * (W - PUCK);
      if (p.x * p.vx > 0) p.vx *= -0.9;
    }
    if (Math.abs(p.z) > L - PUCK && Math.abs(p.x) > GOAL / 2 - PUCK) {
      p.z = Math.sign(p.z) * (L - PUCK);
      if (p.z * p.vz > 0) p.vz *= -0.9;
    }
  }

  function step(delta: number, news: News[], hands: Moving[] = mallets) {
    slide(puck, delta);
    for (const m of hands) {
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
    bounce(puck);
  }

  /* ---------- against a friend ---------- */

  const heard: News[] = []; // what your friend and you said, for the next tick to tell
  let serves = 0;
  let turn = 0; // counts up whenever the puck changes sides: even is the half of who called, odd the other one
  let theirs: Moving = { ...puck }; // the puck in their half, where it must be by now
  let seen: number[] | undefined;
  let asks = 0;
  let asked = 0; // when, by the server's clock like all of these
  let waits = 0; // until when you read
  let tried = [false, false];
  let said = false; // your answer, the goal you let in, or that the time is up
  const glide = { x: 0, z: 0 }; // from where the puck is to where you still see it: what you hear late doesn't make it jump
  const mine = () => turn % 2 === match!.side;
  const place = (who: number) => ({ x: 0, z: who ? -0.3 : 0.3, vx: 0, vz: 0 });

  /** Both do this for the same words, so both know whose puck it is. */
  function begin(who: number) {
    turn = ++serves * 1000 + (who ? 1 - match!.side : match!.side);
    Object.assign(puck, place(who));
    Object.assign(glide, { x: 0, z: 0 });
    theirs = place(who);
    still = 0;
    said = false;
  }
  if (match) begin(match.side); // who called has the first puck

  function pass() {
    turn++;
    theirs = { ...puck };
    still = 0;
  }

  /** The puck is somewhere else all at once. */
  function shift(to: Moving) {
    glide.x += puck.x - to.x;
    glide.z += puck.z - to.z;
    Object.assign(puck, to);
  }

  function against(delta: number, to: Spot, news: News[]) {
    const fade = Math.exp(-delta * 13);
    glide.x *= fade;
    glide.z *= fade;
    const { now, last, side, say, start } = match!;
    const word = last();
    const more = word && word.more.length > 6 ? word.more : undefined;
    for (let i = 0; i < 4; i++) {
      if (more) move(1, { x: -more[5] / 100, z: -more[6] / 100 }, HAND * 1.5, delta / 4);
      move(0, to, HAND, delta / 4);
      if (asking || now() < Math.max(waits, start) || said || !mine()) continue;
      step(delta / 4, news, [mallets[0]]);
      if (puck.z >= L + PUCK) {
        said = true;
        say(ACT.goal, serves);
      } else if (puck.z < 0) pass();
    }
    if (asking && !side && now() > asked + THINK) {
      say(ACT.late, asks);
      asked = now(); // or it would say so every frame
    }
    if (asking || said || now() < Math.max(waits, start)) return;
    if (waits) {
      waits = 0;
      news.push({ kind: "serve" });
    }
    if (more && more !== seen) {
      seen = more;
      const [t, x, z, vx, vz] = more;
      if (Math.floor(t / 1000) === serves && (t > turn || (t === turn && !mine()))) {
        const changed = t > turn;
        turn = t;
        theirs = { x: clamp(-x / 100, -W, W), z: -z / 100, vx: -vx, vz: -vz };
        for (let left = Math.min(word!.ago, 0.4); left > 0; left -= 1 / 120) roll(1 / 120);
        // It comes in at the line, however long the word took: you get the time to stop it
        if (changed && mine()) shift({ ...theirs, z: clamp(theirs.z, 0.001, 0.12) });
      }
    }
    if (mine()) {
      still = Math.hypot(puck.vx, puck.vz) < 0.05 ? still + delta : 0;
      if (still > 9) {
        Object.assign(puck, place(1)); // you had your time
        pass();
      }
      return;
    }
    for (let i = 0; i < 4; i++) roll(delta / 4);
    shift(theirs);
    glide.x += theirs.vx * delta; // that far it moves by itself
    glide.z += theirs.vz * delta;
    if (theirs.z > 0) turn++; // nobody can stop it over there any more, so you needn't wait to hear it
  }

  function roll(delta: number) {
    if (theirs.z < -L - PUCK) return void Object.assign(theirs, { vx: 0, vz: 0 }); // in, but that is for them to say
    slide(theirs, delta);
    bounce(theirs);
  }

  /** The question is over, by an answer of `who` or because the time is up. */
  function settle(at: number, who?: number, hint?: string) {
    const { by, question } = asking!;
    const counts = who === by && hint === undefined;
    if (counts) score[by]++;
    heard.push({ kind: "settled", by, who, counts, question, hint });
    waits = at + (hint !== undefined || tried.filter(Boolean).length > Number(who !== undefined) ? 5000 : 2400);
    asking = undefined;
    over = score[by] >= DUO;
    if (over) heard.push({ kind: "over", won: !by });
    begin(1 - by);
  }

  return {
    /** Where you see the puck. */
    get seen() { return { x: puck.x + glide.x, z: puck.z + glide.z }; },
    /** The puck and your mallet, for your friend. In cm: they are sent with two decimals. */
    get more() {
      const [m] = mallets;
      return [turn, puck.x * 100, puck.z * 100, puck.vx, puck.vz, m.x * 100, m.z * 100];
    },
    /** What your friend said, or you. It counts now. */
    hear(by: number, at: number, [what, a, b]: number[]) {
      if (over || !match) return;
      if (what === ACT.goal && a === serves && !asking) {
        asks++;
        tried = [false, false];
        said = false;
        asked = at;
        asking = { by: 1 - by, question: next() }; // who let it in says so
        heard.push({ kind: "goal", ...asking });
      } else if (!asking || a !== asks) return;
      else if (what === ACT.late && by === match.side) settle(at);
      else if (what === ACT.answer && !tried[by] && asking.question.options[b]) {
        const { hint } = asking.question.options[b];
        tried[by] = true;
        if (hint === undefined || by === asking.by) settle(at, by, hint);
        else heard.push({ kind: "missed", who: by, question: asking.question, hint });
      }
    },
    quit() {
      if (over) return;
      over = true;
      asking = undefined;
      heard.push({ kind: "left" });
    },
    puck,
    mallets,
    score,
    get asking() { return asking; },
    get held() { return held; },
    get over() { return over; },
    /** One try. */
    answer(i: number): News[] {
      if (!asking || over) return [];
      if (match) {
        if (!said) match.say(ACT.answer, asks, i);
        said = true;
        return [];
      }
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
      const news = heard.splice(0);
      if (match && !over) against(delta, to, news);
      if (match || asking || held || over) return news;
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
