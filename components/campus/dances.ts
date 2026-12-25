// How the moves of emotes.ts go: made here from where hands and feet are, not in art/person.py.
import * as T from "three";
import { type Emote, EMOTES } from "./emotes";

type V = readonly [x: number, y: number, z: number];
type Arm = { /** Where the wrist goes. */ at: V; /** Where the elbow points. */ elbow?: V; palm?: V; fingers?: V; /** 1 is a fist. */ fist?: number; /** The first finger stays out of it. */ point?: boolean; /** `at` moves with the head. */ onHead?: boolean };
type Leg = { /** Where the ankle goes. */ at: V; /** Toes up or down, and out. */ tip?: number; turn?: number };
/** A moment of a move, in metres and radians, for somebody of 1.75 m who looks along z and has their left at +x. Turns are around x (forward), y (to their left) and z (over to their right). */
type Shape = { hips?: V; lean?: V; spine?: V; chest?: V; head?: V; /** Shoulders up. */ up?: number; left: Arm; right: Arm; legs?: [left: Leg, right: Leg]; /** Everything goes by the hips instead of the floor. */ loose?: boolean };

const TAU = Math.PI * 2;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (from: number, to: number, v: number) => {
  const k = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return k * k * (3 - 2 * k);
};
/** The same on the other side of the body. */
const flip = (v: V): V => [-v[0], v[1], v[2]];
const both = (arm: Arm): { left: Arm; right: Arm } => ({ left: arm, right: { ...arm, at: flip(arm.at), elbow: arm.elbow && flip(arm.elbow), palm: arm.palm && flip(arm.palm), fingers: arm.fingers && flip(arm.fingers) } });
const FEET: [Leg, Leg] = [{ at: [0.13, 0.085, -0.01], turn: 0.15 }, { at: [-0.13, 0.085, -0.01], turn: -0.15 }];

/** Seconds one round takes, and how the body is at `u`, from 0 to 1. What is held at the end takes longer than its `long`, so that it eases out from there. */
const MOVES: Record<Emote, [seconds: number, (u: number) => Shape]> = {
  SixSeven: [0.9, (u) => {
    const w = Math.sin(u * TAU);
    const hand = (side: 1 | -1): Arm => ({ at: [side * 0.27, 1.1 + side * w * 0.17, 0.32], elbow: [side * 0.5, -1, -0.5], palm: [0, 1, 0.1], fingers: [side * 0.35, 0.1, 1] });
    return { hips: [0, -0.035 + 0.012 * Math.cos(u * 2 * TAU), 0], chest: [0.04, 0, -w * 0.07], head: [0, w * 0.08, w * 0.14], left: hand(1), right: hand(-1) };
  }],
  Dance: [1.9, (u) => {
    const w = Math.sin(u * TAU);
    const beat = Math.abs(Math.sin(u * 2 * TAU));
    const hand = (side: 1 | -1): Arm => {
      const high = (1 + side * w) / 2;
      return { at: [side * mix(0.26, 0.34, high), mix(1.05, 1.56, high), mix(0.3, 0.16, high)], elbow: [side, -0.5, -0.4], palm: [-side * 0.4, 0, 1], fingers: [-side * 0.2, 1, 0.1], fist: 1 };
    };
    return {
      hips: [w * 0.07, -0.05 - 0.045 * beat, 0], lean: [0, w * 0.25, w * 0.1], spine: [0.04, -w * 0.15, -w * 0.12], chest: [0, -w * 0.2, -w * 0.08], head: [0.08 - 0.12 * beat, 0, -w * 0.12],
      left: hand(1), right: hand(-1),
      legs: [{ at: [0.17, 0.085 + 0.06 * Math.max(0, -w), 0], turn: 0.3, tip: 0.5 * Math.max(0, -w) }, { at: [-0.17, 0.085 + 0.06 * Math.max(0, w), 0], turn: -0.3, tip: 0.5 * Math.max(0, w) }],
    };
  }],
  Floss: [1.5, (u) => {
    const side = Math.max(-1, Math.min(1, Math.cos(u * 2 * TAU) * 1.5));
    const front = Math.max(-1, Math.min(1, Math.sin(u * TAU + Math.PI / 4) * 3));
    const hand = (of: 1 | -1): Arm => ({ at: [of * 0.12 + side * 0.32, 0.93, of * front * 0.21 + 0.01], elbow: [of * 0.6, 0, -1], palm: [0, 0, -1], fist: 1 });
    return { hips: [-side * 0.09, -0.04, 0], lean: [0, 0, side * 0.12], spine: [0.05, 0, -side * 0.14], chest: [0, -side * 0.1, -side * 0.02], head: [0, 0, side * 0.05], left: hand(1), right: hand(-1) };
  }],
  Griddy: [2.4, (u) => {
    // Four heels with swinging arms, then glasses made of fingers for two
    const step = Math.sin(u * 3 * TAU);
    const glasses = ease(0.6, 0.68, u) - ease(0.93, 1, u);
    const swing = Math.sin(u * 3 * TAU) * (1 - glasses);
    const hand = (side: 1 | -1): Arm => ({
      at: [side * mix(0.27, 0.1, glasses), mix(1.0 + 0.06 * Math.abs(swing), 1.535, glasses), mix(0.06 + swing * 0.28, 0.17, glasses)],
      elbow: [side * mix(0.5, 1, glasses), -0.3, mix(-1, 0, glasses)], palm: glasses > 0.5 ? [-side * 0.5, 0, -1] : [-side, 0, 0], fingers: glasses > 0.5 ? [-side * 0.4, 1, 0] : undefined, fist: 0.6,
    });
    const heel = (side: 1 | -1): Leg => {
      const k = Math.max(0, side * step);
      return { at: [side * 0.12, 0.085 + 0.02 * k, 0.24 * k], tip: -0.6 * k, turn: side * 0.12 };
    };
    return { hips: [step * -0.03, -0.05 - 0.03 * Math.abs(step), -0.03 * Math.abs(step)], spine: [0.1, 0, 0], chest: [0.06, 0, step * 0.05], head: [-0.05, 0, step * 0.09], left: hand(1), right: hand(-1), legs: [heel(1), heel(-1)] };
  }],
  Dab: [2.6, (u) => {
    const k = ease(0, 0.08, u) + 0.04 * Math.sin(ease(0.08, 0.25, u) * Math.PI);
    return {
      hips: [0.04 * k, -0.03 - 0.05 * k, 0], lean: [0, -0.15 * k, 0], spine: [0.08 * k, -0.1 * k, 0.1 * k], chest: [0.12 * k, -0.1 * k, 0.12 * k], head: [0.62 * k, 0.32 * k, 0.1 * k],
      left: { at: [mix(0.3, -0.16, k), mix(0.95, 1.5, k), mix(0.05, 0.3, k)], elbow: [1, 0.35, 0.5], palm: [0, -0.4, -1], fingers: k > 0.5 ? [-1, 0.45, 0] : undefined },
      right: { at: [mix(-0.3, -0.62, k), mix(0.95, 1.52, k), mix(0.05, 0.12, k)], elbow: [0, -1, -0.4], palm: [0, -1, 0.4], fingers: k > 0.5 ? [-1, 0.45, 0] : undefined },
      legs: [{ at: [0.2, 0.085, 0], turn: 0.3 }, { at: [-0.18, 0.085, 0], turn: -0.3 }],
    };
  }],
  Clap: [0.4, (u) => {
    const open = (1 - Math.cos(u * TAU)) / 2;
    return { hips: [0, -0.025 - 0.01 * open, 0], head: [0.05 * open, 0, 0], ...both({ at: [0.035 + 0.13 * open, 1.17, 0.33], elbow: [1, -0.8, -0.3], palm: [-1, 0, 0.15 * open], fingers: [0.05 + 0.3 * open, 0.9, 0.6] }) };
  }],
  Heart: [1, (u) => {
    const push = Math.max(0, Math.sin(u * TAU)) ** 2;
    return { hips: [0, -0.03, 0], spine: [-0.03, 0, 0], head: [0, 0, 0.1 * Math.sin(u * TAU)], ...both({ at: [0.075, 1.24, 0.3 + 0.06 * push], elbow: [1, -0.25, 0], palm: [0, -0.15, 1], fingers: [-0.7, 0.7, 0], fist: 0.2 }) };
  }],
  Laugh: [1.6, (u) => {
    const ha = Math.sin(u * 7 * TAU);
    const rock = Math.sin(u * TAU);
    return { hips: [0, -0.05, -0.03], spine: [0.12 + 0.16 * rock, 0, 0], chest: [0.05 + 0.1 * rock + 0.03 * ha, 0, 0], head: [-0.12 - 0.2 * rock, 0, 0.06 * Math.sin(u * TAU + 1)], up: 0.12 + 0.05 * ha, ...both({ at: [0.1, 1.03 + 0.012 * ha, 0.2 + 0.06 * rock], elbow: [1, -0.3, -0.5], palm: [-0.2, 0, -1], fingers: [-1, 0, 0.1] }) };
  }],
  Facepalm: [3.2, (u) => {
    const k = ease(0, 0.1, u);
    const no = Math.sin(ease(0.25, 0.7, u) * 2 * TAU) * 0.16;
    return {
      hips: [0, -0.02 - 0.015 * k, 0], spine: [0.08 * k, 0, 0], chest: [0.08 * k, 0, 0], head: [0.42 * k, no, 0],
      left: { at: [0.27, 0.92, 0.04] },
      right: { at: [mix(-0.3, -0.01, k), mix(1.1, 1.47, k), mix(0.25, 0.19, k)], onHead: true, elbow: [-0.7, -1, 0.5], palm: [0.1, 0, -1], fingers: [0.2, 1, -0.05] },
    };
  }],
  Shrug: [2.4, (u) => {
    const k = ease(0, 0.12, u);
    return { hips: [0, -0.03, 0], spine: [-0.04 * k, 0, 0], head: [0.03, 0, 0.2 * k], up: 0.3 * k, ...both({ at: [mix(0.28, 0.4, k), mix(0.95, 1.17, k), mix(0.05, 0.23, k)], elbow: [0.35, -1, -0.5], palm: [0, 1, 0.25], fingers: [1, 0.1, 0.5] }) };
  }],
  PushUps: [1.5, (u) => {
    const high = mix(0.2, 0.47, (1 + Math.cos(u * TAU)) / 2); // the shoulders
    const slope = Math.asin((high - 0.1) / 1.233);
    const ankle = -0.68;
    return {
      hips: [0, 0.11 + 0.795 * Math.sin(slope) - 0.88, ankle + 0.795 * Math.cos(slope)], lean: [Math.PI / 2 - slope, 0, 0], head: [-0.5, 0, 0],
      ...both({ at: [0.25, 0.055, 0.44], elbow: [1, 0.3, -0.8], palm: [0, -1, 0], fingers: [0.1, 0, 1] }),
      legs: [{ at: [0.09, 0.11, ankle], tip: 1.35 }, { at: [-0.09, 0.11, ankle], tip: 1.35 }],
    };
  }],
  Flip: [1.2, (u) => {
    const down = ease(0, 0.16, u) - ease(0.16, 0.26, u) + 0.8 * (ease(0.74, 0.8, u) - ease(0.84, 1, u));
    const air = Math.max(0, Math.min(1, (u - 0.23) / 0.53));
    const tuck = ease(0.1, 0.4, air) - ease(0.65, 0.95, air);
    const reach = ease(0.12, 0.24, u) - ease(0.3, 0.45, u);
    const lift = 0.02 + 0.3 * down + 0.4 * tuck; // how far the feet are pulled up
    return {
      loose: true, hips: [0, -0.02 - 0.3 * down + 4 * 0.95 * air * (1 - air), 0], lean: [0.35 * down * (1 - air) - TAU * ease(0.05, 0.97, air), 0, 0], spine: [0.3 * tuck, 0, 0], head: [0.2 * tuck, 0, 0],
      ...both({ at: [mix(0.32, 0.2, tuck), mix(mix(0.98, 0.7, tuck), 1.72, reach), mix(-0.12 * down + 0.05, 0.3, tuck)], elbow: [1, 0, -0.6], fist: tuck }),
      legs: [{ at: [0.12, 0.085 + lift, 0.16 * tuck - 0.1 * down], tip: 0.3 * tuck }, { at: [-0.12, 0.085 + lift, 0.16 * tuck - 0.1 * down], tip: 0.3 * tuck }],
    };
  }],
  Sleep: [4, (u) => {
    const breath = Math.sin(u * TAU);
    return {
      loose: true, hips: [0, 0.125 - 0.88, 0], lean: [-Math.PI / 2, 0, 0], chest: [0.02 * breath, 0, 0], head: [0.18, 0.12, 0.08],
      ...both({ at: [0.1, 1.5, -0.13], onHead: true, elbow: [1, 0.25, 0], palm: [0, 0, 1], fingers: [-1, 0.1, 0] }),
      legs: [{ at: [0.13, 0.3, 0.02], turn: 0.3, tip: 0.3 }, { at: [-0.12, 0.1, -0.02], turn: -0.35, tip: 0.3 }],
    };
  }],
  AsAnAI: [6, (u) => {
    // Three slow nods as if it knew, then a look to the side: was that right?
    const nod = Math.sin(ease(0.04, 0.62, u) * 3 * Math.PI) ** 2;
    const look = ease(0.66, 0.72, u) - ease(0.9, 0.97, u);
    return {
      hips: [0, -0.004, 0], lean: [0.02 * look, 0, 0], head: [0.2 * nod - 0.05 * look, 0.62 * look, -0.1 * look],
      left: { at: [0.215, 0.875, 0.01], elbow: [0.2, 0, -1], palm: [-1, 0, 0] },
      right: { at: [-0.235, 1.33 - 0.022 * nod, 0.23], elbow: [-0.35, -1, -0.2], palm: [1, 0, 0.3], fingers: [0, 1, 0.12 + 0.12 * nod], fist: 1, point: true },
      legs: [{ at: [0.075, 0.085, -0.01] }, { at: [-0.075, 0.085, -0.01] }],
    };
  }],
  Sup: [2.4, (u) => {
    // Round and round from the hips, the chin first
    const [s, c] = [Math.sin(u * TAU), Math.cos(u * TAU)];
    const hand = (side: 1 | -1): Arm => ({ at: [side * 0.33 + s * 0.16, 0.95 + side * s * 0.05, 0.08 - c * 0.13], elbow: [side * 0.6, -0.3, -1], palm: [-side * 0.3, 0.2, 1], fingers: [side * 0.45, -1, 0.35], fist: 0.25 });
    return {
      hips: [-s * 0.05, -0.04, c * 0.045], lean: [-0.05 - c * 0.07, 0, -s * 0.08], spine: [-0.06 - c * 0.13, 0, -s * 0.16], chest: [-c * 0.08, -s * 0.12, -s * 0.1], head: [-0.2 + c * 0.1, s * 0.12, s * 0.2],
      left: hand(1), right: hand(-1), legs: [{ at: [0.19, 0.085, 0], turn: 0.35 }, { at: [-0.19, 0.085, 0], turn: -0.35 }],
    };
  }],
  Sax: [4.8, (u) => {
    // Four phrases, each bigger than the one before, and the last one right down to the knees
    const part = Math.min(3, Math.floor(u * 4));
    const k = Math.sin((u * 4 - part) * Math.PI) ** 2;
    const loud = k * [0.3, 0.5, 0.75, 1.1][part];
    const side = part % 2 ? 1 : -1;
    const trill = 0.007 * Math.sin(u * 24 * TAU) * k;
    return {
      hips: [side * 0.05 * loud, -0.03 - 0.14 * loud, 0.09 * loud], lean: [-0.12 * loud, side * 0.2 * loud, 0], spine: [0.1 - 0.42 * loud, 0, side * 0.08 * loud], chest: [0.08 - 0.3 * loud, 0, side * 0.06 * loud], head: [0.16 - 0.12 * loud, 0, side * 0.1 * loud], up: 0.1 + 0.12 * loud,
      left: { at: [0.03, 1.35 + trill, 0.2], onHead: true, elbow: [1, -0.5, 0.2], palm: [-0.5, 0, -1], fingers: [-1, 0.25, 0.2], fist: 0.45 },
      right: { at: [-0.12, 1.12 - trill, 0.29], onHead: true, elbow: [-1, -0.3, -0.5], palm: [1, 0.2, -0.2], fingers: [0.4, -0.4, 1], fist: 0.45 },
      legs: [{ at: [0.15, 0.085, 0.03], turn: 0.25, tip: 0 }, { at: [-0.15, 0.085, -0.05], turn: -0.25, tip: 0 }],
    };
  }],
};

/** How far one second of each goes, so that feet don't slide. */
export const PACE = { Walk: 1.8, Run: 3.9 };
/** From the ankle, on a flat foot: where the heel and the ball of the foot touch the floor. */
const [HEEL, BALL] = [-0.05, 0.125];
const ANKLE = 0.085;

/** One leg at `u`: on the floor for the first `rests` of a round, where it goes back as fast as the body goes on, and then forward again through the air.
 * It lands `lands` in front of the hips, toes up by `heel`, rolls over the ball and leaves with the heel up by `push`. `lift` is how high the ankle gets halfway. */
function stride(u: number, side: 1 | -1, go: { far: number; rests: number; lands: number; heel: number; push: number; lift: number; wide: number }): Leg {
  const { far, rests, lands, heel, push, lift, wide } = go;
  /** The ankle of a foot that has touched the floor for `k` of that time. */
  const floor = (k: number) => {
    const tip = -heel * (1 - ease(0, 0.2, k)) + push * ease(0.5, 1.05, k);
    const pivot = tip < 0 ? HEEL : BALL;
    return { tip, y: ANKLE * Math.cos(tip) + pivot * Math.sin(tip), z: lands - far * rests * k + pivot - pivot * Math.cos(tip) + ANKLE * Math.sin(tip) };
  };
  const k = u / rests;
  if (k < 1) {
    const { tip, y, z } = floor(k);
    return { at: [side * wide, y, z], tip, turn: side * 0.07 };
  }
  const s = (u - rests) / (1 - rests);
  const [from, to] = [floor(1), floor(0)];
  const back = -far * (1 - rests) * 0.7; // it leaves and lands nearly as fast as the floor
  const z = from.z + (to.z - from.z) * s * s * (3 - 2 * s) + back * s * (1 - s) * (1 - 2 * s);
  return { at: [side * wide, mix(from.y, to.y, ease(0, 1, s)) + lift * Math.sin(Math.PI * s ** 0.8) ** 1.5, z], tip: mix(from.tip, to.tip, ease(0.1, 0.85, s)), turn: side * 0.07 };
}

/** Made for people of 1.75 m who go as fast as PACE says. The left foot lands at 0 and the right one halfway. */
const GAITS: Record<keyof typeof PACE, [seconds: number, (u: number) => Shape]> = {
  Walk: [0.8, (u) => {
    const legs = { far: PACE.Walk * 0.8, rests: 0.57, lands: 0.385, heel: 0.36, push: 0.95, lift: 0.035, wide: 0.085 };
    const [c, s] = [Math.cos(u * TAU), Math.sin(u * TAU)]; // c is 1 when the left foot is in front, s when all of you is on it
    const arm = (side: 1 | -1): Arm => {
      const front = -side * Math.cos(u * TAU - 0.25); // a little after the legs
      return { at: [side * (0.262 - 0.035 * Math.max(0, front)), 0.925 + 0.035 * front + 0.03 * Math.max(0, front) ** 2, 0.03 + 0.19 * front], elbow: [side * 0.35, -0.1, -1], fist: 0.3 };
    };
    return {
      hips: [0.022 * s, -0.031 - 0.027 * Math.cos(2 * u * TAU - 0.35), 0], lean: [0.035, -0.13 * c, -0.035 * s], spine: [0.015, 0.09 * c, 0.03 * s], chest: [0, 0.14 * c, 0.012 * s],
      head: [-0.045 + 0.012 * Math.cos(2 * u * TAU), -0.1 * c, 0], left: arm(1), right: arm(-1), legs: [stride(u, 1, legs), stride((u + 0.5) % 1, -1, legs)],
    };
  }],
  Run: [0.62, (u) => {
    const legs = { far: PACE.Run * 0.62, rests: 0.32, lands: 0.33, heel: 0.12, push: 1.05, lift: 0.3, wide: 0.07 };
    const c = Math.cos((u - 0.05) * TAU);
    const arm = (side: 1 | -1): Arm => {
      const front = -side * Math.cos((u - 0.09) * TAU);
      const k = (1 + front) / 2;
      return { at: [side * mix(0.27, 0.15, k), mix(1.03, 1.27, k), mix(-0.07, 0.3, k)], elbow: [side * 0.5, -0.35, -1], palm: [-side, 0, 0], fist: 0.75 };
    };
    return {
      hips: [0, -0.055 - 0.04 * Math.cos((2 * u - 0.32) * TAU), 0], lean: [0.13, -0.2 * c, 0], spine: [0.05, 0.13 * c, 0], chest: [0.03, 0.24 * c, 0], head: [-0.14, -0.17 * c, 0],
      left: arm(1), right: arm(-1), legs: [stride(u, 1, legs), stride((u + 0.5) % 1, -1, legs)],
    };
  }],
};

/** What the right arm does over whatever the rest of the body does: it carries something, or brings it to the mouth. */
const ARMS: Record<"Hold" | "Bite", [seconds: number, (u: number) => Shape]> = {
  Hold: [1, () => ({ left: { at: [0.27, 0.92, 0.04] }, right: { at: [-0.2, 1.08, 0.27], elbow: [-0.4, -1, -0.5], palm: [0.5, 1, 0], fingers: [0.35, 0, 1], fist: 0.25 } })],
  Bite: [1, () => ({ left: { at: [0.27, 0.92, 0.04] }, right: { at: [-0.09, 1.42, 0.2], onHead: true, elbow: [-0.9, -1, 0.2], palm: [0.2, 0.5, -1], fingers: [0.7, 0.7, 0], fist: 0.25 } })],
};
const ARM = /^(clav|upperArm|foreArm|hand|thumb|point|pointTip|fist|fistTip)R$/;

const FPS = 24;

/** The clips, for people with these bones. `up` is which bone holds one, `at` where it is. */
export function moves(bones: { name: string; up: number; at: T.Vector3 }[]): T.AnimationClip[] {
  const index = Object.fromEntries(bones.map(({ name }, i) => [name, i]));
  const at = (name: string) => bones[index[name]].at;
  const toward = (from: string, to: string) => at(to).clone().sub(at(from)).normalize();
  const euler = ([x, y, z]: V) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, "YXZ"));
  const vec = (v: V) => new T.Vector3(...v);
  /** Turns the frame `a`, `b` into the frame `c`, `d`. Each pair is square on each other. */
  const turned = (a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3) =>
    new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(c, d, c.clone().cross(d)).multiply(new T.Matrix4().makeBasis(a, b, a.clone().cross(b)).transpose()));
  const square = (v: T.Vector3, to: T.Vector3) => v.addScaledVector(to, -v.dot(to)).normalize();

  const all = { ...MOVES, ...GAITS, ...ARMS };
  return [...EMOTES, "Walk" as const, "Run" as const, "Hold" as const, "Bite" as const].map((name) => {
    const [seconds, shape] = all[name];
    const count = Math.round(seconds * (name in GAITS ? 2 : 1) * FPS); // feet that leave the floor are quick
    const times = Array.from({ length: count + 1 }, (_, i) => (i / count) * seconds);
    const turns: Record<string, number[]> = {};
    const places: number[] = [];

    for (let i = 0; i <= count; i++) {
      const s = shape(i / count);
      const world: Record<string, { q: T.Quaternion; p: T.Vector3 }> = {}; // of the bones so far
      /** Puts a bone on the one that holds it. `q` is its turn by itself, or with `whole` that of the world. */
      const put = (bone: string, q: T.Quaternion, whole = false) => {
        const holder = world[bones[bones[index[bone]].up]?.name];
        const local = whole && holder ? holder.q.clone().invert().multiply(q) : q;
        const last = (turns[bone] ??= []);
        // The short way round from the last one
        if (last.length && last.at(-4)! * local.x + last.at(-3)! * local.y + last.at(-2)! * local.z + last.at(-1)! * local.w < 0) local.set(-local.x, -local.y, -local.z, -local.w);
        last.push(local.x, local.y, local.z, local.w);
        world[bone] = holder
          ? { q: holder.q.clone().multiply(local), p: at(bone).clone().sub(bones[bones[index[bone]].up].at).applyQuaternion(holder.q).add(holder.p) }
          : { q: local.clone(), p: at(bone).clone().add(vec(s.hips ?? [0, 0, 0])) };
      };
      put("hips", euler(s.lean ?? [0, 0, 0]));
      places.push(...world.hips.p.toArray());
      put("spine", euler(s.spine ?? [0, 0, 0]));
      put("chest", euler(s.chest ?? [0, 0, 0]));
      const [x, y, z] = s.head ?? [0, 0, 0];
      put("neck", euler([x * 0.35, y * 0.35, z * 0.35]));
      put("head", euler([x * 0.65, y * 0.65, z * 0.65]));
      const by = (part: string, v: V) => vec(v).sub(at(part)).applyQuaternion(world[part].q).add(world[part].p);
      const way = (v: V) => (s.loose ? vec(v).applyQuaternion(world.hips.q) : vec(v));

      /** Upper and lower part, so that the end comes to `goal`. Gives the way the lower part goes, and round what it bends. */
      const limb = ([upper, lower, end]: [string, string, string], goal: T.Vector3, pole: T.Vector3, hinge: T.Vector3) => {
        const { p } = world[upper];
        const [a, b] = [at(upper).distanceTo(at(lower)), at(lower).distanceTo(at(end))];
        const line = goal.clone().sub(p);
        const far = Math.max(Math.abs(a - b) + 0.02, Math.min(a + b - 0.001, line.length()));
        line.normalize();
        const out = square(pole, line);
        const near = (a * a + far * far - b * b) / (2 * a * far);
        const first = line.clone().multiplyScalar(near).addScaledVector(out, Math.sqrt(Math.max(0, 1 - near * near)));
        const second = line.clone().multiplyScalar(far).addScaledVector(first, -a).normalize();
        const axis = out.clone().cross(line);
        const rest = (from: string, to: string) => {
          const d = toward(from, to);
          return [d, square(hinge.clone(), d)] as const;
        };
        return { first: turned(...rest(upper, lower), first, axis), second: turned(...rest(lower, end), second, axis), line: second, axis };
      };

      for (const [side, arm, sign] of [["L", s.left, 1], ["R", s.right, -1]] as const) {
        put(`clav${side}`, euler([0, 0, sign * (s.up ?? 0)]));
        const [upper, lower, hand] = [`upperArm${side}`, `foreArm${side}`, `hand${side}`];
        world[upper] = { q: world[`clav${side}`].q, p: at(upper).clone().sub(at(`clav${side}`)).applyQuaternion(world[`clav${side}`].q).add(world[`clav${side}`].p) };
        const goal = arm.onHead ? by("head", arm.at) : s.loose ? by("hips", arm.at) : vec(arm.at);
        const rest = toward(lower, hand);
        const { first, second, line, axis } = limb([upper, lower, hand], goal, way(arm.elbow ?? [sign * 0.4, 0, -1]), rest.clone().cross(new T.Vector3(0, 0, 1)));
        // The palm is on the side to which the left elbow bends, and on the other side of the right one
        const fingers = arm.fingers ? way(arm.fingers).normalize() : line.clone();
        const inside = axis.clone().multiplyScalar(sign);
        const palm = square(arm.palm ? way(arm.palm) : inside.clone(), fingers);
        const flat = square(palm.clone(), line);
        const twist = Math.atan2(inside.clone().cross(flat).dot(line), inside.dot(flat));
        put(upper, first, true);
        put(lower, new T.Quaternion().setFromAxisAngle(line, twist * 0.5).multiply(second), true); // half of it, like a real forearm
        const palm0 = rest.clone().cross(new T.Vector3(0, 0, 1)).multiplyScalar(sign);
        put(hand, turned(rest, palm0, fingers, palm), true);
        const curl = rest.clone().cross(palm0);
        for (const [finger, much] of [["point", 1.35], ["pointTip", 1.5], ["fist", 1.35], ["fistTip", 1.5], ["thumb", 0.5]] as const) put(finger + side, new T.Quaternion().setFromAxisAngle(curl, arm.point && finger.startsWith("point") ? 0 : much * (0.12 + 0.88 * (arm.fist ?? 0))));
      }
      for (const [side, leg] of [["L", (s.legs ?? FEET)[0]], ["R", (s.legs ?? FEET)[1]]] as const) {
        const [upper, lower, foot] = [`thigh${side}`, `shin${side}`, `foot${side}`];
        world[upper] = { q: world.hips.q, p: at(upper).clone().sub(at("hips")).applyQuaternion(world.hips.q).add(world.hips.p) };
        const knee = new T.Vector3(Math.sin(leg.turn ?? 0), 0, Math.cos(leg.turn ?? 0));
        const { first, second } = limb([upper, lower, foot], s.loose ? by("hips", leg.at) : vec(leg.at), knee.applyQuaternion(world.hips.q), new T.Vector3(1, 0, 0));
        put(upper, first, true);
        put(lower, second, true);
        const flat = euler([leg.tip ?? 0, leg.turn ?? 0, 0]);
        put(foot, s.loose ? world.hips.q.clone().multiply(flat) : flat, true);
      }
    }
    if (name === "Hold" || name === "Bite")
      return new T.AnimationClip(name, seconds, Object.entries(turns).filter(([bone]) => ARM.test(bone)).map(([bone, values]) => new T.QuaternionKeyframeTrack(`${bone}.quaternion`, times, values)));
    return new T.AnimationClip(name, seconds, [
      new T.VectorKeyframeTrack("hips.position", times, places),
      ...Object.entries(turns).map(([bone, values]) => new T.QuaternionKeyframeTrack(`${bone}.quaternion`, times, values)),
    ]);
  });
}
