// The cat from the secret tunnel (secret.ts). It lives on whoever found it: it sits on their head, climbs about on them, and meows.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Vec3 } from "./kit";
import type { Look } from "./people";
import { ball, BOTH, horn, loft, spike } from "./worn";

export type Coat = Exclude<Look["pet"], "none">;
const COATS: Record<Coat, [fur: string, dark: string, light: string]> = {
  ginger: ["#e58a3a", "#b85f22", "#fbf3e4"],
  tuxedo: ["#34343f", "#22222b", "#f6f3ec"],
  snow: ["#f1ece2", "#cfc6b8", "#ffffff"],
};
/** Where each of its bones turns, standing with its feet at 0 and looking to +z. */
const JOINTS = {
  body: [0, 0.1, -0.06], head: [0, 0.158, 0.078], jaw: [0, 0.168, 0.125], frontL: [0.028, 0.1, 0.058], frontR: [-0.028, 0.1, 0.058],
  backL: [0.031, 0.1, -0.06], backR: [-0.031, 0.1, -0.06], tail: [0, 0.138, -0.09], tip: [0, 0.2, -0.142],
} satisfies Record<string, Vec3>;
type Joint = keyof typeof JOINTS;
const NAMES = Object.keys(JOINTS) as Joint[];
const UP: Partial<Record<Joint, Joint>> = { head: "body", jaw: "head", frontL: "body", frontR: "body", backL: "body", backR: "body", tail: "body", tip: "tail" };

const shapes = new Map<Coat, T.BufferGeometry>();
const fur = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });

/** One mesh, whatever moves: every corner hangs on one bone. */
function shape(coat: Coat) {
  const known = shapes.get(coat);
  if (known) return known;
  const [main, dark, light] = COATS[coat];
  const bits: [form: T.BufferGeometry, color: string, joint: Joint][] = [
    [ball(0.05, 0.046, 0.095, 0, 0.12, -0.005, 14), main, "body"], [ball(0.036, 0.04, 0.03, 0, 0.115, 0.072, 10), light, "body"],
    ...[0.03, -0.015, -0.06].map((z): (typeof bits)[number] => [new T.TorusGeometry(1, 0.075, 4, 10, 1.9).rotateZ(Math.PI / 2 - 0.95).scale(0.0485 * Math.sqrt(1 - ((z + 0.005) / 0.1) ** 2), 0.045 * Math.sqrt(1 - ((z + 0.005) / 0.1) ** 2), 0.09).translate(0, 0.12, z), dark, "body"]),
    // A collar with a bell
    [new T.TorusGeometry(0.036, 0.0065, 5, 14).rotateX(Math.PI / 2 - 0.75).translate(0, 0.155, 0.078), "#d8344a", "body"], [ball(0.011, 0.011, 0.011, 0, 0.128, 0.103, 8), "#e9b83f", "body"],
    [ball(0.063, 0.054, 0.054, 0, 0.198, 0.1, 14), main, "head"],
    ...[-0.022, 0, 0.022].map((x): (typeof bits)[number] => [ball(0.0055, 0.004, 0.024, x, 0.2495 - Math.abs(x) * 0.25, 0.098, 6), dark, "head"]),
    [ball(0.0075, 0.0055, 0.006, 0, 0.191, 0.1585, 6), "#ef8c9c", "head"],
    [ball(0.02, 0.01, 0.012, 0, 0.1725, 0.142, 8), "#8e2f3d", "head"], // the inside of its mouth, behind the chin
    [ball(0.017, 0.0085, 0.0145, 0, 0.17, 0.1445, 8), light, "jaw"],
    // It is a cool cat
    [new T.BoxGeometry(0.03, 0.006, 0.006).translate(0, 0.217, 0.1535), "#15151b", "head"],
    [ball(0.024, 0.0175, 0.007).rotateY(0.3).translate(0.03, 0.211, 0.15), "#15151b", "head"], [ball(0.024, 0.0175, 0.007).rotateY(-0.3).translate(-0.03, 0.211, 0.15), "#15151b", "head"],
    [horn([[0, 0.132, -0.085], [0, 0.152, -0.118], [0, 0.2, -0.142]], () => 0.0115, 6, 7), main, "tail"],
    [horn([[0, 0.196, -0.1405], [0, 0.235, -0.146], [0, 0.272, -0.132]], (t) => 0.0115 - 0.002 * t, 6, 7), main, "tip"], [ball(0.0125, 0.018, 0.0125, 0, 0.274, -0.131, 8), light, "tip"],
    ...BOTH.flatMap((s): typeof bits => [
      [spike(0.024, 0.044, 0.1, s * 0.25, [s * 0.036, 0.232, 0.092], 5), main, "head"], [spike(0.014, 0.03, 0.16, s * 0.25, [s * 0.0365, 0.234, 0.1025], 5), "#ef9aa6", "head"],
      [ball(0.0175, 0.0135, 0.0145, s * 0.0125, 0.182, 0.148, 8), light, "head"],
      [ball(0.0075, 0.0045, 0.002).rotateZ(s * 0.5).translate(s * 0.022, 0.217, 0.1585), "#8fa3c8", "head"], // a glint
      [new T.BoxGeometry(0.004, 0.005, 0.05).translate(s * 0.0555, 0.213, 0.122), "#15151b", "head"],
      ...(["front", "back"] as const).flatMap((end): typeof bits => {
        const [x, y, z] = JOINTS[`${end}${s > 0 ? "L" : "R"}`];
        const wide = end === "back" ? 0.024 : 0.018;
        return [[loft(8, [[0.0125, 0.006], [0.0145, 0.05], [wide, 0.1], [0, 0.118]]).translate(x, 0, z), main, `${end}${s > 0 ? "L" : "R"}`], [ball(0.0165, 0.0115, 0.0205, x, y - 0.0885, z + 0.006, 8), light, `${end}${s > 0 ? "L" : "R"}`]];
      }),
    ]),
  ];
  const all = bits.map(([form, color, joint]) => {
    const plain = form.index ? form.toNonIndexed() : form;
    const { count } = plain.attributes.position;
    const { r, g, b } = new T.Color(color);
    const out = new T.BufferGeometry().setAttribute("position", plain.attributes.position).setAttribute("normal", plain.attributes.normal);
    out.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
    out.setAttribute("skinIndex", new T.Uint8BufferAttribute(Array.from({ length: count }, () => [NAMES.indexOf(joint), 0, 0, 0]).flat(), 4));
    out.setAttribute("skinWeight", new T.Float32BufferAttribute(Array.from({ length: count }, () => [1, 0, 0, 0]).flat(), 4));
    return out;
  });
  const made = mergeGeometries(all);
  shapes.set(coat, made);
  return made;
}

/** Where it can be on somebody. */
export type Spot = "head" | "left" | "right" | "floor";
type Does = "sit" | "walk" | "stand";
/** What it does all day, by the second it starts. Then it begins again. */
const DAY: [from: number, spot: Spot, does: Does][] = [
  [0, "head", "sit"], [13, "head", "walk"], [17, "left", "sit"], [24, "head", "sit"], [36, "right", "stand"], [38, "floor", "walk"], [44, "right", "stand"], [45.5, "head", "stand"],
];
const LONG = 47;
/** What it does `t` seconds into its day. `still` is whether they stand, and `calm` that they stand or sit: otherwise it holds on to the head. */
export function plan(t: number, calm: boolean, still: boolean): [spot: Spot, does: Does] {
  if (!calm) return ["head", "sit"];
  const [, spot, does] = DAY.findLast(([from]) => from <= ((t % LONG) + LONG) % LONG)!;
  return spot === "floor" && !still ? ["right", "sit"] : [spot, does];
}

const HOP = 0.55; // seconds
const LAP = { floor: 0.36, head: 0.028 }; // how far from the middle it walks round
const YAPS = 0.65; // seconds that its mouth is open

/** A cat of its own, looking to +z, with the floor under it at 0. */
export function buildCat(coat: Coat) {
  const bones = NAMES.map(() => new T.Bone());
  const joint = Object.fromEntries(NAMES.map((name, i) => [name, bones[i]])) as Record<Joint, T.Bone>;
  const group = new T.Group();
  for (const name of NAMES) {
    const up = UP[name];
    joint[name].position.set(...JOINTS[name]).sub(new T.Vector3(...(up ? JOINTS[up] : [0, 0, 0])));
    (up ? joint[up] : group).add(joint[name]);
  }
  const mesh = new T.SkinnedMesh(shape(coat), fur);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false; // it goes with who it sits on, or is right in front of you
  group.add(mesh);
  mesh.bind(new T.Skeleton(bones, NAMES.map((name) => new T.Matrix4().makeTranslation(...JOINTS[name]).invert())), new T.Matrix4());
  let [sits, walks, yapped, last] = [1, 0, -9, 0];

  return {
    group,
    wear: (next: Coat) => void (mesh.geometry = shape(next)),
    meow: () => void (yapped = last),
    /** Call every frame. `flat` is 1 in the air: then its legs stretch. */
    tick(seconds: number, does: Does, stretch = 0, calm = false) {
      const k = calm ? 1 : 1 - Math.exp(-Math.max(0, seconds - last) * 9);
      last = seconds;
      sits += (Number(does === "sit") - sits) * k;
      walks += (Number(does === "walk") - walks) * k;
      const t = calm ? 0 : seconds;
      const step = t * 11;
      const yap = calm ? 0 : Math.max(0, Math.sin(Math.min(1, (seconds - yapped) / YAPS) * Math.PI));
      const pitch = -0.78 * sits + 0.25 * stretch;
      joint.body.position.y = JOINTS.body[1] - 0.05 * sits + Math.abs(Math.sin(step)) * 0.006 * walks;
      joint.body.position.z = JOINTS.body[2] + 0.02 * sits;
      joint.body.rotation.set(pitch, 0, Math.sin(step) * 0.05 * walks);
      // It looks about, a new way every few seconds
      const look = (n: number) => Math.sin(Math.floor(n) * 12.9) + (Math.sin(Math.floor(n + 1) * 12.9) - Math.sin(Math.floor(n) * 12.9)) * T.MathUtils.smoothstep(n % 1, 0.85, 1);
      joint.head.rotation.set(-pitch - 0.42 * yap + 0.12 * look(t / 3.1 + 7), 0.5 * look(t / 2.7) * (1 - walks) * (1 - yap), 0.14 * look(t / 4.3 + 3));
      joint.jaw.rotation.x = 0.62 * yap;
      joint.jaw.position.y = JOINTS.jaw[1] - JOINTS.head[1] - 0.007 * yap;
      for (const [leg, s, end] of [["frontL", 1, 1], ["frontR", -1, 1], ["backL", -1, -1], ["backR", 1, -1]] as const) {
        const swing = Math.sin(step) * s * 0.55 * walks - end * 0.9 * stretch;
        joint[leg].rotation.x = -pitch + swing - (end < 0 ? 1.2 * sits : 0);
        joint[leg].scale.y = end > 0 ? 1 + 0.32 * sits : 1;
      }
      const wag = Math.sin(t * (1.4 + 3 * walks));
      joint.tail.rotation.set(-1.25 * sits - pitch * 0.2, 0, 0.35 * wag);
      joint.tip.rotation.set(0.5 * sits * Math.sin(t * 0.9), 0, 0.6 * Math.sin(t * (1.4 + 3 * walks) - 0.9));
    },
  };
}

/** The one that lives on somebody. `at` gives where a spot on them is now, and which way it is turned. `phase` keeps two cats from doing the same. */
export function createPet(coat: Coat, phase: number, still: boolean, at: (spot: Spot, to: T.Vector3, turn: T.Quaternion) => void) {
  const cat = buildCat(coat);
  let [spot, old, since]: [Spot, Spot, number] = [still ? "head" : "floor", "floor", -9];
  let begun: number | undefined;
  const [from, turned, out, round, axis] = [new T.Vector3(), new T.Quaternion(), new T.Vector3(), new T.Quaternion(), new T.Vector3(0, 1, 0)];
  return {
    ...cat,
    /** Call every frame, after they have moved. */
    tick(seconds: number, calm: boolean, stands: boolean) {
      begun ??= seconds - (phase * 7.3) % 11;
      const [next, does] = still ? (["head", "sit"] as const) : plan(seconds - begun, calm, stands);
      if (next !== spot) [old, spot, since] = [spot, next, seconds];
      const { group } = cat;
      at(spot, group.position, group.quaternion);
      const far = does === "walk" ? LAP[spot === "floor" ? "floor" : "head"] : 0;
      if (far) {
        const a = ((seconds - since) * Math.PI * 2) / (spot === "floor" ? 4.6 : 4);
        group.position.add(out.set(Math.sin(a) * far, 0, Math.cos(a) * far).applyQuaternion(group.quaternion));
        group.quaternion.multiply(round.setFromAxisAngle(axis, a + Math.PI / 2));
      }
      const u = still ? 1 : Math.min(1, (seconds - since) / HOP);
      if (u < 1) {
        at(old, from, turned);
        const k = T.MathUtils.smoothstep(u, 0, 1);
        group.position.lerpVectors(from, out.copy(group.position), k).y += 0.16 * Math.sin(u * Math.PI);
        group.quaternion.slerpQuaternions(turned, round.copy(group.quaternion), k);
      }
      cat.tick(seconds, u < 1 ? "stand" : does, u < 1 ? Math.sin(u * Math.PI) : 0, still);
    },
  };
}
