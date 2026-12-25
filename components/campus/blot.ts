// Blot, the ink monster of the hunt (hunt.ts). art/blot.py makes the shape and the bones, this moves them.
import * as T from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Mode } from "./hunt";
import { file } from "./file";

let model: Promise<GLTF> | undefined;

export function loadBlot() {
  model ??= new GLTFLoader().loadAsync(file("/models/blot.glb")).catch((error) => {
    model = undefined; // so the next try loads again
    throw error;
  });
  return model;
}

/** How far in front of its feet the locker door has to be when it looks in, so that its fingers lie on it. */
export const DOOR = 1.02;
const PEER = new T.Vector3(0, 1.5, 0.75); // its eyes then
const SMALL = 0.12; // the size of a hamster
const STANCE = 0.14; // half the way between its feet
const HANG = 0.42; // from the wrist down to the tips of its fingers
const TOES = 0.22; // how far they are ahead of the ankle

const { clamp, lerp, smoothstep } = T.MathUtils;
const { sin, cos, abs, PI } = Math;
const TAU = PI * 2;
const dice = (n: number) => ((((sin(n * 127.1) * 43758.5453) % 1) + 1) % 1) * 2 - 1;
/** Somewhere between -1 and 1: goes to a new spot, waits there, goes on. */
const wander = (t: number, seed: number) => lerp(dice(Math.floor(t) + seed), dice(Math.floor(t) + 1 + seed), smoothstep(t % 1, 0, 0.3));
/** Up to 1 and back between `from` and `to`. */
const pulse = (t: number, from: number, to: number) => (t > from && t < to ? sin((PI * (t - from)) / (to - from)) : 0);

/** One moment of the body. Angles in radians, forward and to its left are positive; hands are seen from their shoulders, x is away from the body. */
const REST = {
  high: 0.88, // the hips
  out: 0,
  lean: 0.2, // hips, then the back, then the neck
  bend: 0.4,
  neck: 0.4,
  twist: 0,
  roll: 0,
  nod: 0, // where the face looks, whatever the body does
  look: 0,
  tilt: 0,
  jaw: 0.1,
  crest: 0, // the splash on its head stands up
  shrug: 0,
  wide: 1, // eyes
  stare: 0, // they follow the camera
  gazeX: 0,
  gazeY: 0,
  lx: 0.1, ly: -0.9, lz: 0.15,
  rx: 0.1, ry: -0.9, rz: 0.15,
  elbowUp: -0.2, // elbows point out to the side, and so much up and back
  elbowBack: 0.7,
  wristL: 0, // towards the palm
  wristR: 0,
  curlL: 0.25,
  curlR: 0.25,
  spread: 0.3,
  fidget: 0, // fingers play
  knees: 0.13, // how high the feet come up
};
type Shape = typeof REST;
const KEYS = Object.keys(REST) as (keyof Shape)[];

/** `t` seconds, `since` this began, `step` goes round once for a step left and a step right, `wild` is 0 with less motion. */
type Act = (p: Shape, t: number, since: number, step: number, wild: number) => void;
const ACTS: Record<Exclude<Mode, "ask"> | "door" | "open", Act> = {
  // Creeps about, stops to listen, sniffs
  lurk(p, t, _, step) {
    const [sniff, up] = [pulse(t % 7.3, 4.6, 6.4), smoothstep(wander(t * 0.23, 40), 0.1, 0.5)];
    p.high = 0.79 + sin(t * 0.9) * 0.015;
    p.lean = 0.36;
    p.bend = 0.85;
    p.neck = 0.42;
    p.twist = sin(step) * 0.12 + sin(t * 0.6) * 0.06;
    p.roll = sin(t * 0.75) * 0.05;
    p.nod = 0.1 - sniff * (0.3 + sin(t * 19) * 0.05);
    p.look = wander(t * 0.42, 1) * 0.8;
    p.tilt = wander(t * 0.42, 20) * 0.3;
    p.jaw = 0.1 + sin(t * 1.3) * 0.04;
    p.gazeX = wander(t * 0.9, 7);
    p.gazeY = wander(t * 0.9, 9) * 0.5;
    p.lx = 0.07;
    p.lz = 0.24 - sin(step) * 0.16;
    p.ly = -0.78;
    // One hand comes up and stays in the air for a while
    p.rx = lerp(0.07, 0.02, up);
    p.ry = lerp(-0.78, -0.42, up);
    p.rz = lerp(0.24 + sin(step) * 0.16, 0.5, up);
    p.wristR = up * 0.9;
    p.curlR = 0.25 + up * 0.25;
    p.fidget = 0.35 + up * 0.4;
    p.knees = 0.2;
  },
  chase(p, t, _, step, wild) {
    p.high = 0.83;
    p.lean = 0.68;
    p.bend = 0.5;
    p.neck = 0.2;
    p.twist = sin(step) * 0.28;
    p.roll = cos(step) * 0.1;
    p.nod = 0.08;
    p.look = sin(step) * 0.1;
    p.tilt = cos(step + 0.6) * 0.2 * wild;
    p.jaw = 0.82 + sin(step * 2) * 0.12 * wild;
    p.stare = 1;
    p.crest = -0.5;
    p.lx = 0.3 - sin(step) * 0.08;
    p.rx = 0.3 + sin(step) * 0.08;
    p.ly = -0.16 + cos(step) * 0.2;
    p.ry = -0.16 - cos(step) * 0.2;
    p.lz = 0.7 + sin(step) * 0.22;
    p.rz = 0.7 - sin(step) * 0.22;
    p.wristL = -0.35 - cos(step) * 0.4;
    p.wristR = -0.35 + cos(step) * 0.4;
    p.curlL = 0.45 - sin(step) * 0.3;
    p.curlR = 0.45 + sin(step) * 0.3;
    p.spread = 1;
    p.elbowUp = 0.1;
    p.elbowBack = 0;
    p.knees = 0.24;
  },
  // It had you a moment ago: stands up, looks left and right, a finger at its chin
  seek(p, t) {
    p.high = 0.89;
    p.lean = 0.08;
    p.bend = 0.42;
    p.neck = 0.4;
    p.look = wander(t * 0.62, 3) * 1.15;
    p.twist = p.look * 0.3;
    p.tilt = 0.28 + wander(t * 0.62, 30) * 0.3;
    p.nod = 0.12 + wander(t * 0.62, 50) * 0.12;
    p.jaw = 0.16;
    p.crest = 0.35;
    p.gazeX = clamp(p.look * 1.2, -1, 1);
    p.lx = 0.02;
    p.ly = -0.5;
    p.lz = 0.36;
    p.wristL = 0.8;
    p.rx = -0.06;
    p.ry = 0.0;
    p.rz = 0.42;
    p.wristR = -0.3;
    p.curlR = 0.75;
    p.elbowUp = -0.7;
    p.fidget = 1;
  },
  // Looks into a locker. `tick` puts its eyes and its left hand in place
  door(p, t, _, __, wild) {
    p.high = 0.9;
    p.out = -0.05;
    p.lean = 0.42;
    p.bend = 0.62;
    p.neck = 0.35;
    p.nod = 0.06 + wander(t * 0.35, 12) * 0.05;
    p.look = wander(t * 0.35, 15) * 0.14;
    p.tilt = 0.34 + wander(t * 0.35, 18) * 0.2 + sin(t * 0.8) * 0.03 * wild;
    p.jaw = 0.13 + pulse(t % 6.1, 3, 5.5) * 0.2;
    p.stare = pulse(t % 5.3, 0.2, 1.3) ? 0 : 1; // looks past you once in a while
    p.gazeX = sin(t * 2.4);
    p.gazeY = -0.3;
    p.wristL = -1.0;
    p.curlL = 0.3;
    p.spread = 0.9;
    p.elbowUp = -0.4;
    p.elbowBack = 0.2;
    p.rx = 0.12;
    p.rz = 0.3;
    p.ry = -0.85;
    p.fidget = 0.4;
  },
  // Bends over you, and its mouth opens more and more
  open(p, t, since, _, wild) {
    const more = smoothstep(since, 0.3, 9);
    p.high = 0.93;
    p.out = -0.12;
    p.lean = 0.34;
    p.bend = 0.62;
    p.neck = 0.62;
    p.nod = 0.42;
    p.look = sin(t * 0.7) * 0.1;
    p.tilt = sin(t * 0.55) * 0.22;
    p.roll = sin(t * 0.55) * 0.06;
    p.jaw = 0.18 + more * 0.8 + sin(t * 23) * 0.012 * more * wild;
    p.stare = 1;
    p.shrug = 0.05;
    p.crest = 0.3 + more * 0.4;
    p.lx = p.rx = 0.62;
    p.ly = 0.12 + sin(t * 0.9) * 0.05;
    p.ry = 0.12 + sin(t * 0.9 + 1.4) * 0.05;
    p.lz = p.rz = 0.42;
    p.wristL = p.wristR = 0.75;
    p.curlL = 0.4 + sin(t * 1.1) * 0.12;
    p.curlR = 0.4 + sin(t * 1.1 + 1) * 0.12;
    p.spread = 1;
    p.elbowUp = 0.9;
    p.elbowBack = 0.1;
    p.fidget = 0.5;
  },
  // Snaps forward, then can't stop laughing
  bite(p, t, since, _, wild) {
    const [back, snap, laugh] = [pulse(since, 0, 0.24), pulse(since, 0.14, 0.62), smoothstep(since, 0.55, 0.9)];
    const shake = sin(t * 15) * laugh * wild;
    p.high = 0.9 - snap * 0.1 + abs(shake) * 0.035;
    p.out = snap * 0.3 - back * 0.12;
    p.lean = 0.3 + snap * 0.5 - back * 0.2 - laugh * 0.16;
    p.bend = 0.6 + shake * 0.07;
    p.neck = 0.45 - snap * 0.3;
    p.nod = 0.25 - snap * 0.2 - laugh * 0.42 + shake * 0.06;
    p.tilt = sin(t * 4.2) * 0.3 * laugh;
    p.roll = sin(t * 4.2) * 0.1 * laugh;
    p.jaw = 0.25 + pulse(since, 0.05, 0.42) * 0.9 + laugh * (0.32 + 0.24 * shake);
    p.crest = laugh * 0.4;
    p.shrug = laugh * (0.05 + shake * 0.025);
    p.stare = 1;
    p.lx = p.rx = lerp(0.2, -0.05, laugh);
    p.lz = p.rz = lerp(0.7, 0.36, laugh);
    p.ly = lerp(-0.1, -0.4, laugh) + shake * 0.03;
    p.ry = lerp(-0.1, -0.44, laugh) - shake * 0.03;
    p.wristL = p.wristR = laugh * 0.5;
    p.curlL = p.curlR = 0.6;
    p.spread = 0.8;
    p.elbowUp = lerp(0.1, -0.2, laugh);
    p.elbowBack = 0.1;
    p.fidget = laugh * 1.4;
  },
  // Its hands over its head, away from here
  flee(p, t, _, step, wild) {
    const wobble = sin(t * 13) * wild;
    p.high = 0.86;
    p.lean = 0.36;
    p.bend = 0.42;
    p.neck = 0.3;
    p.nod = 0.22 + wobble * 0.06;
    p.twist = sin(step) * 0.2;
    p.roll = cos(step) * 0.16;
    p.tilt = -cos(step) * 0.34 * wild;
    p.jaw = 0.5 + wobble * 0.14;
    p.crest = 0.7;
    p.wide = 0.36;
    p.gazeX = wander(t * 3, 5);
    p.shrug = 0.09;
    p.lx = 0.02 + cos(step) * 0.07;
    p.rx = 0.02 - cos(step) * 0.07;
    p.ly = 0.66 + wobble * 0.03;
    p.ry = 0.66 - wobble * 0.03;
    p.lz = p.rz = 0.2;
    p.wristL = 1.1 + wobble * 0.3;
    p.wristR = 1.1 - wobble * 0.3;
    p.curlL = p.curlR = 0.35;
    p.spread = 0.9;
    p.elbowUp = 0.25;
    p.elbowBack = -0.2;
    p.fidget = 1.2;
    p.knees = 0.3;
  },
  // Going down: the face turns up, so the eyes are the last to go
  gone(p, t) {
    p.high = 0.92;
    p.lean = 0.1;
    p.bend = 0.2;
    p.neck = 0.2;
    p.nod = -0.32;
    p.tilt = sin(t * 0.8) * 0.16;
    p.jaw = 0.4;
    p.crest = -1.6;
    p.gazeX = wander(t * 1.4, 5);
    p.gazeY = 0.4;
    p.lx = p.rx = 0.45;
    p.ly = p.ry = -0.45;
    p.lz = p.rz = 0.4;
    p.spread = 1;
  },
};
const NAMES = Object.keys(ACTS) as (keyof typeof ACTS)[];

type Joint = { bone: T.Object3D; parent?: Joint; rest: T.Vector3; at: T.Vector3; turn: T.Quaternion };

/** Blot stands on the origin and faces +z, about 2.3 m tall when upright. */
export function buildBlot(source: GLTF, calm: boolean) {
  const group = clone(source.scene);
  const flow = { value: 0 };
  const you = new T.Vector3(); // the camera
  group.traverse((node) => {
    if (!(node instanceof T.SkinnedMesh)) return;
    const ink = node.material.name === "Ink";
    node.material = ink ? inkOf(node.material, flow) : glowOf(node.material);
    node.castShadow = ink;
    node.receiveShadow = ink;
    node.frustumCulled = false; // its box is that of the pose in the file
    if (!ink) node.onBeforeRender = (_, __, camera) => void you.setFromMatrixPosition(camera.matrixWorld);
  });

  const joints = new Map<string, Joint>();
  const joint = (name: string): Joint => {
    const known = joints.get(name);
    if (known) return known;
    const bone = group.getObjectByName(name)!;
    const parent = name === "hips" ? undefined : joint(bone.parent!.name); // everything is reckoned from "body", which the hips hang on
    const rest = bone.position.clone();
    if (parent) rest.add(parent.rest);
    const made = { bone, parent, rest, at: rest.clone(), turn: new T.Quaternion() };
    joints.set(name, made);
    return made;
  };
  const [body, puddle] = ["body", "puddle"].map((name) => group.getObjectByName(name)!);
  const [hips, spine, chest, neck, head, jaw, chin, crest] = ["hips", "spine", "chest", "neck", "head", "jaw", "chin", "crest"].map(joint);
  const back = [spine, chest, neck];
  const hem = ["F", "B", "L", "R"].map((tag) => joint(`hem${tag}`).bone);
  const face = new T.Vector3(0, 0, 0); // the middle between its eyes, seen from the head

  const [v, to, out, hinge, third] = Array.from({ length: 5 }, () => new T.Vector3());
  const q = new T.Quaternion();
  const m = new T.Matrix4();
  const e = new T.Euler(0, 0, 0, "YXZ");

  /** Works out where a joint is, from its own turn and those above it. */
  function place(j: Joint) {
    j.at.copy(j.bone.position);
    j.turn.copy(j.bone.quaternion);
    if (!j.parent) return;
    j.at.applyQuaternion(j.parent.turn).add(j.parent.at);
    j.turn.premultiply(j.parent.turn);
  }
  /** Turns a joint to `turn` as seen from the body, whatever the joints above it do. */
  function settle(j: Joint, turn: T.Quaternion) {
    j.bone.quaternion.copy(j.parent!.turn).invert().multiply(turn);
    place(j);
  }
  const basis = (into: T.Quaternion, along: T.Vector3, side: T.Vector3) => into.setFromRotationMatrix(m.makeBasis(side, along, third.crossVectors(side, along)));

  /** Two bones and what hangs on them. `pole` is where the elbow or knee points in the file. */
  function limb(names: [string, string, string], pole: T.Vector3) {
    const [upper, lower, end] = names.map(joint);
    const [a, b] = [lower.rest.distanceTo(upper.rest), end.rest.distanceTo(lower.rest)];
    const [undoUpper, undoLower] = [[upper, lower], [lower, end]].map(([from, till]) => {
      const along = till.rest.clone().sub(from.rest).normalize();
      return basis(new T.Quaternion(), along, along.clone().cross(pole).normalize()).invert();
    });
    return {
      upper, lower, end,
      /** How far ahead the upper bone points. */
      swing: () => Math.atan2(lower.at.z - upper.at.z, upper.at.y - lower.at.y),
      /** Brings the end to `goal`, bending towards `way`. */
      reach(goal: T.Vector3, way: T.Vector3) {
        place(upper);
        to.subVectors(goal, upper.at);
        const far = clamp(to.length(), 0.1, (a + b) * 0.998);
        to.normalize();
        out.copy(way).addScaledVector(to, -way.dot(to)).normalize();
        hinge.crossVectors(to, out);
        const x = (a * a - b * b + far * far) / (2 * far);
        const high = Math.sqrt(Math.max(0, a * a - x * x));
        settle(upper, basis(q, v.copy(to).multiplyScalar(x / a).addScaledVector(out, high / a), hinge).multiply(undoUpper));
        settle(lower, basis(q, v.copy(to).multiplyScalar((far - x) / b).addScaledVector(out, -high / b), hinge).multiply(undoLower));
      },
    };
  }

  const sides = ([[1, "L"], [-1, "R"]] as const).map(([side, tag]) => {
    const arm = limb([`upper${tag}`, `fore${tag}`, `hand${tag}`], new T.Vector3(0, 0, -1));
    const along = arm.end.rest.clone().sub(arm.upper.rest).normalize();
    const palm = new T.Vector3(side * along.y, -side * along.x, 0); // where it faces: in, and down
    const undoHand = basis(new T.Quaternion(), along, along.clone().cross(palm)).invert();
    const fingers = [0, 1, 2, 3].map((i) => {
      const [bone, tip] = [joint(`finger${i}${tag}`), joint(`tip${i}${tag}`)];
      const way = tip.rest.clone().sub(bone.rest).normalize();
      return { bone: bone.bone, tip: tip.bone, axis: way.clone().cross(palm).normalize(), fan: Math.asin(clamp(way.z, -1, 1)) * -side };
    });
    const leg = limb([`thigh${tag}`, `shin${tag}`, `foot${tag}`], new T.Vector3(0, 0, 1));
    const [eye, pupil] = [joint(`eye${tag}`), joint(`pupil${tag}`)];
    face.addScaledVector(eye.rest, 0.5);
    return {
      side, arm, leg, fingers, palm, undoHand,
      shoulder: arm.upper.bone.position.clone(),
      eye: eye.bone, pupil: pupil.bone,
      roam: side > 0 ? 0.24 : 0.36, // how far the pupil turns to get near the rim: the eyes are pieces of balls of different size
      goal: new T.Vector3(),
    };
  });
  face.sub(head.rest);
  /** Turns a hand by hand: which way the fingers point, and where the palm faces. */
  function lay({ arm: { end }, undoHand }: (typeof sides)[number], along: T.Vector3, palm: T.Vector3, much: number) {
    place(end);
    along.normalize();
    basis(q, along, hinge.crossVectors(along, palm).normalize()).multiply(undoHand);
    settle(end, q.slerp(end.turn, 1 - much));
  }
  const ankle = sides[0].leg.end.rest.y;

  // How much of each act Blot is doing, 0 to 1
  const share = Object.fromEntries(NAMES.map((name) => [name, 0])) as Record<keyof typeof ACTS, number>;
  const [draft, pose] = [{ ...REST }, { ...REST }];
  let mode: Mode | undefined;
  let since = 0;
  let step = 0;
  let go = 0; // walking, 0 to 1
  let shuffle = 0; // turning on the spot
  let turned = 0;
  let size = 1;
  let look = 0; // where the head was: the splash on it comes after
  let passed = 0;
  const ease = (rate: number) => 1 - Math.exp(-passed * rate);
  const lag = new T.Vector3();

  // The faster, the longer the strides and the shorter the time on the ground: a foot on the ground goes back exactly as fast as Blot goes ahead
  const strideAt = (pace: number) => 0.7 + 0.46 * pace;
  const groundAt = (pace: number) => Math.min(0.62, 0.9 / strideAt(pace));
  function legs(pace: number) {
    const [stride, ground] = [strideAt(pace), groundAt(pace)];
    const reach = (stride * ground) / 2;
    const still = 1 - go;
    for (const { side, leg, goal } of sides) {
      const at = (step / TAU + (side > 0 ? 0 : 0.5)) % 1;
      const air = clamp((at - ground) / (1 - ground), 0, 1);
      const ahead = air ? lerp(-reach, reach, air * air * (3 - 2 * air)) : reach - stride * at;
      const lifted = sin(PI * air ** 0.85);
      const off = smoothstep(at / ground, 0.6, 1) * (1 - air); // the heel comes up before the foot does
      const pitch = (off * 0.7 + (air && 0.5 * (1 - air) - 0.35 * air * air - lifted * 0.15)) * go;
      goal.set(side * lerp(STANCE, 0.075, go), ankle, side * 0.09 * still + (ahead + pose.lean * 0.12) * go);
      goal.y += lifted * pose.knees * go + (Math.max(0, sin(step) * side) * 0.05 * shuffle + abs(ahead) * go * 0.3) * still;
      goal.y += Math.max(0, sin(pitch)) * TOES; // it rolls over its toes
      goal.z += (1 - cos(pitch)) * TOES;
      v.set(side * lerp(0.6, 0.3, go), 0, 1);
      leg.reach(goal, v);
      settle(leg.end, q.setFromEuler(e.set(pitch, side * lerp(0.4, 0.15, go), 0)));
    }
  }

  return {
    group,
    /** Every frame. `reach` 0 to 1: leans down to the slits of a locker door (eyes at 1.5 m, 0.75 m in front of its feet). */
    tick(seconds: number, delta: number, state: { mode: Mode; speed: number; up: number; reach: number; small?: boolean }) {
      const first = !mode;
      passed = first ? 9e9 : delta;
      const wild = calm ? 0 : 1;
      const t = seconds * (calm ? 0.5 : 1);
      since = mode === state.mode ? since + delta : 0;
      mode = state.mode;
      flow.value = calm ? 0 : seconds;
      size += ((state.small ? SMALL : 1) - size) * ease(5);

      // Steps
      const run = state.speed / size;
      const pace = Math.min(6, run);
      const spin = Math.atan2(sin(group.rotation.y - turned), cos(group.rotation.y - turned)) / delta;
      turned = group.rotation.y;
      shuffle += (Math.min(1, abs(first ? 0 : spin) * 0.7) * (1 - go) - shuffle) * ease(8);
      go += (Math.min(1, run / 0.5) - go) * ease(9);
      step = (step + delta * TAU * (run / strideAt(pace) + shuffle * 1.3)) % (TAU * 100);

      // The acts, laid over each other
      let sum = 0;
      for (const name of NAMES) {
        const doing = name === "door" || name === "open" ? Number(mode === "ask") * (name === "door" ? state.reach : 1 - state.reach) : Number(name === mode);
        share[name] += (doing - share[name]) * ease(11);
        if (share[name] < 0.003) share[name] = 0;
        sum += share[name];
      }
      for (const key of KEYS) pose[key] = 0;
      for (const name of NAMES) {
        if (!share[name]) continue;
        Object.assign(draft, REST);
        ACTS[name](draft, t, since, step, wild);
        for (const key of KEYS) pose[key] += (draft[key] * share[name]) / sum;
      }
      const door = share.door / sum;
      const p = pose;

      // The trunk. It is lowest when it lands on a foot
      const landing = step - PI * groundAt(pace);
      const bob = -cos(landing * 2) * (0.012 + 0.011 * pace) * go;
      hips.bone.position.set(cos(landing) * 0.035 * go + sin(t * 0.75) * 0.02 * wild * (1 - go), p.high + bob, p.out);
      hips.bone.rotation.set(p.lean, -p.twist * 0.6, p.roll, "YXZ");
      spine.bone.rotation.set(p.bend * 0.4, p.twist * 0.7, -p.roll * 0.4);
      chest.bone.rotation.set(p.bend * 0.6 + sin(t * 1.5) * 0.02, p.twist * 0.7, -p.roll * 0.4);
      neck.bone.rotation.set(p.neck, p.look * 0.3, p.tilt * 0.25);
      place(hips);
      back.forEach(place);
      settle(head, q.setFromEuler(e.set(p.nod, p.look, p.tilt)));
      if (door) {
        // Moves the hips so that the eyes come to the slits
        v.copy(face).applyQuaternion(head.turn).add(head.at).sub(PEER).multiplyScalar(-door);
        hips.bone.position.add(v);
        place(hips);
        back.forEach(place);
        place(head);
      }
      jaw.bone.rotation.x = p.jaw * 0.85 - 0.13;
      jaw.bone.position.y = jaw.rest.y - head.rest.y - Math.max(0, p.jaw - 0.3) * 0.06;

      legs(pace);

      // Going down into its puddle. The hands hold on to the floor for as long as they can
      const gone = 1 - clamp(state.up, 0, 1);
      const flat = 1 - gone * 0.2;
      const wideBody = 1 + gone * 0.35;
      const sink = (gone * (head.at.y + 0.36) + smoothstep(gone, 0.86, 1) * 0.3) * flat;
      body.position.y = -sink * size;
      body.scale.set(wideBody * size, flat * size, wideBody * size);
      puddle.scale.setScalar(Math.max(0.001, smoothstep(gone, 0, 0.4) * size * (1 + sin(t * 1.7) * 0.02)));
      puddle.rotation.y = 0.4;
      const hold = smoothstep(gone, 0.12, 0.4);

      for (const s of sides) {
        const { side, arm, fingers, goal, palm } = s;
        const left = side > 0;
        arm.upper.bone.position.copy(s.shoulder).y += p.shrug;
        place(arm.upper);
        goal.set((left ? p.lx : p.rx) * side, left ? p.ly : p.ry, left ? p.lz : p.rz).add(arm.upper.at);
        if (left && door) goal.lerp(v.set(0.19, 1.0 + sin(t * 0.7) * 0.01, DOOR - 0.185), door);
        goal.y = Math.max(goal.y, HANG); // the fingers just touch the floor
        const pull = smoothstep(gone, 0.62, 0.95);
        if (hold) goal.lerp(v.set(side * lerp(0.46, 0.16, pull), (sink + 0.045 - smoothstep(gone, 0.88, 1) * 0.6) / flat, lerp(0.42, 0.1, pull)), hold);
        v.set(side, lerp(p.elbowUp, 0.9, hold), -p.elbowBack * (1 - hold));
        arm.reach(goal, v);
        const wrist = lerp(left ? p.wristL : p.wristR, 0.2, hold);
        arm.end.bone.rotation.set(0, 0, -side * wrist);
        if (left && door) lay(s, v.set(-0.2, 1, 0), third.set(0, 0, 1), door); // upright, the tips of the fingers on the door
        if (hold) lay(s, v.set(side * lerp(0.5, -0.3, pull), 0, 1), third.set(0, -1, 0), hold); // flat on the floor
        const curl = lerp(left ? p.curlL : p.curlR, 0.12, hold);
        for (let i = 0; i < 4; i++) {
          const { bone, tip, axis, fan } = fingers[i];
          const play = sin(t * (3.1 + i * 0.7) + i * 1.9 + side) * 0.16 * p.fidget;
          bone.quaternion.setFromAxisAngle(axis, curl * 0.7 + play).premultiply(q.setFromAxisAngle(palm, fan * (p.spread - 0.3) * 0.7));
          tip.quaternion.setFromAxisAngle(axis, curl * 1.3 + play * 1.4);
        }
      }

      // Eyes: they blink one after the other, and find the camera
      v.copy(you);
      group.worldToLocal(v).divideScalar(size);
      v.sub(head.at).applyQuaternion(q.copy(head.turn).invert()).normalize();
      const seen = p.stare * smoothstep(v.z, 0, 0.3);
      for (const { side, eye, pupil, roam } of sides) {
        const blink = calm ? 0 : pulse((t + side) % (side > 0 ? 4.7 : 6.1), 0, 0.2);
        eye.scale.set(p.wide, p.wide * (1 - blink * 0.92), 1);
        pupil.rotation.set(-lerp(p.gazeY, clamp(v.y * 1.9, -1, 1), seen) * roam, lerp(p.gazeX, clamp(v.x * 1.9, -1, 1), seen) * roam, 0);
      }

      // What comes after: the splash on its head, the drops at its chin, the threads round its legs
      const slow = ease(8);
      v.subVectors(lag, head.at);
      lag.copy(head.at).addScaledVector(v, 1 - slow);
      look += (p.look - look) * slow;
      crest.bone.rotation.set(clamp(v.z * 2.2 + v.y * 2, -0.5, 0.5) - p.crest * -0.35 - go * pace * 0.02, clamp((look - p.look) * 0.7, -0.5, 0.5), clamp(-v.x * 2.5, -0.4, 0.4));
      chin.bone.rotation.set(clamp(-(p.nod + p.jaw * 0.85) * 0.75 - v.z * 3, -1.1, 0.8), 0, -p.tilt * 0.8 + clamp(v.x * 3, -0.4, 0.4));
      chin.bone.scale.y = 1 + abs(sin(t * 0.8)) * 0.18 * wild + clamp(v.y * 1.5, -0.2, 0.3);
      const l = sides[0].leg.swing();
      const r = sides[1].leg.swing();
      hem[0].rotation.x = -p.lean - Math.max(l, r, 0);
      hem[1].rotation.x = -p.lean - Math.min(l, r, 0) * 0.8;
      hem[2].rotation.x = -p.lean - l * 0.8;
      hem[3].rotation.x = -p.lean - r * 0.8;
    },
  };
}

/** Wet black ink: it shines, it runs, and from close by one can read what it is made of. */
function inkOf(source: T.MeshStandardMaterial, flow: { value: number }) {
  // Nearly a metal: black in any light, and still it shines
  const ink = new T.MeshStandardMaterial({ name: "Ink", map: source.map, roughness: 0.25, metalness: 0.93 });
  ink.onBeforeCompile = (shader) => {
    shader.uniforms.flow = flow;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRest;\nvarying vec3 vSide;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position;\nvSide = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRest;\nvarying vec3 vSide;\nuniform float flow;")
      .replace("#include <map_fragment>", `
        vec3 front = texture2D(map, vec2(vRest.x * sign(vSide.z), -vRest.y) * 1.9).rgb;
        vec3 flank = texture2D(map, vec2(vRest.z * -sign(vSide.x), -vRest.y) * 1.9).rgb;
        vec3 pen = mix(front, flank, smoothstep(-0.2, 0.2, abs(vSide.x) - abs(vSide.z))) * smoothstep(3.0, 0.7, vViewPosition.z);
        diffuseColor.rgb = vec3(0.105, 0.11, 0.14);`)
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.diffuseContribution += pen * 0.22;")
      .replace("#include <normal_fragment_maps>", `
        vec3 run = vRest * vec3(46.0, 15.0, 46.0) + vec3(0.0, flow * 0.9, 0.0);
        normal = normalize(normal + 0.11 * vec3(sin(run.x + 2.0 * sin(run.y)), sin(run.y * 1.3 + run.z), sin(run.z + 2.0 * sin(run.y + 1.0))));`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance = vec3(0.010, 0.014, 0.030) * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.5);");
  };
  return ink;
}

/** Eyes and teeth. The paler, the more they glow. The eyes are holes in the ink: behind them is a page of an exercise book. */
function glowOf(source: T.MeshStandardMaterial) {
  const glow = new T.MeshLambertMaterial({ name: "Glow", vertexColors: true, color: "#8f8f8f", emissive: "#ffffff", emissiveIntensity: 0.62 });
  source.dispose();
  glow.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRest;")
      .replace("#include <color_fragment>", `
        vec3 page = vColor.rgb;
        float near = smoothstep(3.0, 0.8, vViewPosition.z) * step(1.99, vRest.y) * step(0.3, page.r); // no lines on the teeth and the pupils
        page = mix(page, page * vec3(0.42, 0.58, 0.95), near * smoothstep(0.0011, 0.0004, abs(fract(vRest.y / 0.021) - 0.5) * 0.021));
        page = mix(page, page * vec3(0.95, 0.4, 0.42), near * smoothstep(0.0011, 0.0004, abs(vRest.x - 0.052)));
        diffuseColor.rgb *= page;`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= page * vColor.r * vColor.r;");
  };
  return glow;
}
