// What people can wear that is made here and not in person.glb: mostly the jokes. Every one is low poly and hangs on one bone.
import * as T from "three";
import type { Kind, Part, Rgb } from "./person";

/** A corner of the sheet of cloth without relief. */
export const BLANK = 0.9985;

/** Colours that only these things have. */
export const MORE: Record<string, [Rgb, Kind]> = {
  bun: [[226, 150, 70], "dull"], seed: [[255, 240, 205], "dull"], patty: [[96, 52, 34], "dull"], cheese: [[255, 190, 36], "plain"], leaf: [[116, 186, 62], "plain"],
  orange: [[244, 104, 34], "plain"], yellow: [[255, 208, 44], "plain"], green: [[104, 178, 74], "dull"], red: [[222, 48, 70], "plain"], pink: [[244, 140, 160], "plain"], wine: [[150, 24, 56], "gloss"], paper: [[250, 248, 242], "dull"],
  blue: [[76, 143, 208], "dull"], deep: [[36, 84, 168], "dull"], fur: [[142, 146, 156], "dull"], soot: [[58, 58, 68], "dull"], wood: [[204, 152, 96], "dull"], shell: [[232, 214, 178], "plain"], glass: [[40, 52, 62], "gloss"], crust: [[206, 122, 48], "dull"], choco: [[92, 50, 34], "plain"],
};
type Pair = [number, number];
type Bit = [form: T.BufferGeometry, slot: string];

const circle = (n: number) => Array.from({ length: n }, (_, i): Pair => [Math.sin((i / n) * 2 * Math.PI), Math.cos((i / n) * 2 * Math.PI)]);
/** Two wide, with the point in front. */
const HEART = Array.from({ length: 28 }, (_, i): Pair => {
  const t = (i / 28) * 2 * Math.PI;
  return [-(Math.sin(t) ** 3), (5 * Math.cos(2 * t) + 2 * Math.cos(3 * t) + Math.cos(4 * t) - 13 * Math.cos(t)) / 16];
});
const SQUARE = circle(24).map(([x, z]): Pair => [x / (x ** 6 + z ** 6) ** (1 / 6), z / (x ** 6 + z ** 6) ** (1 / 6)]);
const STAR = circle(10).map(([x, z], i): Pair => (i % 2 ? [x, z] : [x * 0.46, z * 0.46]));

/** A skin over rings: the outline at each size and height, from the bottom up. */
export function loft(shape: Pair[] | number, rings: Pair[]) {
  const outline = typeof shape === "number" ? circle(shape) : shape;
  const n = outline.length;
  const form = new T.BufferGeometry();
  form.setAttribute("position", new T.Float32BufferAttribute(rings.flatMap(([size, y]) => outline.flatMap(([x, z]) => [x * size, y, z * size])), 3));
  form.setIndex(rings.slice(1).flatMap(([size], r) => outline.flatMap((_, i) => {
    const [a, b] = [r * n + i, r * n + ((i + 1) % n)];
    return [...(rings[r][0] ? [a, b, b + n] : []), ...(size ? [a, b + n, a + n] : [])]; // a ring that is a point needs half of them
  })));
  form.computeVertexNormals();
  return form;
}
export const ball = (rx: number, ry: number, rz: number, x = 0, y = 0, z = 0, n = 14) =>
  loft(circle(n), circle(n).slice(0, n / 2 + 1).map(([out, up]): Pair => [out, -up])).scale(rx, ry, rz).translate(x, y, z);
const brick = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => new T.BoxGeometry(Math.abs(x1 - x0), y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

/** Pieces as one part that hangs on one bone. */
export function join(slots: string[], bone: number, bits: Bit[]): Part {
  const count = bits.reduce((sum, [form]) => sum + form.attributes.position.count, 0);
  const part: Part = {
    count, position: new Float32Array(count * 3), normal: new Float32Array(count * 3), uv: new Float32Array(count * 2).fill(BLANK), paint: new Uint8Array(count * 4), bones: new Uint8Array(count * 4), weights: new Float32Array(count * 4),
    index: new Uint16Array(bits.reduce((sum, [form]) => sum + form.index!.count, 0)),
  };
  let [at, end] = [0, 0];
  for (const [form, slot] of bits) {
    part.position.set(form.attributes.position.array, at * 3);
    part.normal.set(form.attributes.normal.array, at * 3);
    for (const v of form.index!.array) part.index[end++] = at + v;
    for (const stop = at + form.attributes.position.count; at < stop; at++) {
      part.paint.set([slots.indexOf(slot), slots.indexOf(slot), 0, 255], at * 4);
      part.bones[at * 4] = bone;
      part.weights[at * 4] = 1;
    }
  }
  return part;
}

/** How far these parts reach from a point inside them. */
/** A tube through points, as thick at each part of the way as `wide` says. */
export function horn(points: [number, number, number][], wide: (t: number) => number, steps: number, sides = 8) {
  const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  const form = new T.TubeGeometry(path, steps, 1, sides);
  const at = form.attributes.position as T.BufferAttribute;
  const [p, middle] = [new T.Vector3(), new T.Vector3()];
  for (let i = 0; i < at.count; i++) {
    const t = Math.floor(i / (sides + 1)) / steps;
    path.getPointAt(t, middle);
    p.fromBufferAttribute(at, i).sub(middle).multiplyScalar(wide(t)).add(middle);
    at.setXYZ(i, p.x, p.y, p.z);
  }
  form.computeVertexNormals();
  return form;
}
/** A pointed tuft or an ear: from a round foot to a point `to` metres up its own axis, leaning `x` forward and `z` to their left. */
export const spike = (wide: number, to: number, x: number, z: number, at: [number, number, number], sides = 6) => loft(circle(sides), [[wide, 0], [wide * 0.72, to * 0.45], [0, to]]).rotateX(x).rotateZ(-z).translate(...at);

export function reach(parts: Pick<Part, "position" | "index">[], from: T.Vector3, to: T.Vector3) {
  const ray = new T.Ray(from, to);
  const [a, b, c, hit] = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()];
  let far = 0;
  for (const { position, index } of parts)
    for (let i = 0; i < index.length; i += 3)
      if (ray.intersectTriangle(a.fromArray(position, index[i] * 3), b.fromArray(position, index[i + 1] * 3), c.fromArray(position, index[i + 2] * 3), false, hit)) far = Math.max(far, hit.distanceTo(from));
  return far;
}
export const FRONT = new T.Vector3(0, 0, 1);

/** A line drawn on the front of a part. `wide` is half of it, along the way. */
function stroke(on: Part, points: Pair[], wide: (t: number) => number, steps = 12) {
  const path = new T.CatmullRomCurve3(points.map(([x, y]) => new T.Vector3(x, y, 0)));
  const at: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const [p, d, w] = [path.getPoint(i / steps), path.getTangent(i / steps), wide(i / steps)];
    for (const side of [-w, w]) {
      const [x, y] = [p.x - d.y * side, p.y + d.x * side];
      at.push(x, y, reach([on], new T.Vector3(x, y, 0), FRONT) + 0.0022);
    }
    if (i < steps) index.push(2 * i, 2 * i + 2, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 1);
  }
  const form = new T.BufferGeometry();
  form.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  form.setIndex(index);
  form.computeVertexNormals();
  return form;
}

export const BOTH = [-1, 1];
export const TIP = 0.3; // how far a burger leans to the front, so that you see that it is a heart

export function make(parts: Record<string, Part>, slots: string[], bone: (name: string) => number): Record<string, Part> {
  const wavy = (much: number, waves: number) => HEART.map(([x, z], i): Pair => [x * (1 + much * Math.cos((i / 28) * waves * 2 * Math.PI)), z * (1 + much * Math.cos((i / 28) * waves * 2 * Math.PI))]);
  const burger: Bit[] = [
    [loft(HEART, [[0, -0.01], [0.14, -0.01], [0.158, -0.004], [0.166, 0.01], [0.16, 0.028]]), "bun"],
    [loft(HEART, [[0.15, 0.022], [0.172, 0.027], [0.176, 0.038], [0.17, 0.05], [0.14, 0.053]]), "patty"],
    [loft(wavy(0.05, 7), [[0.15, 0.05], [0.18, 0.046], [0.182, 0.052], [0.17, 0.058], [0.14, 0.058]]), "cheese"],
    [loft(wavy(0.045, 14), [[0.14, 0.056], [0.182, 0.058], [0.188, 0.066], [0.172, 0.072], [0.14, 0.074]]), "leaf"],
    [loft(HEART, [[0.15, 0.068], [0.172, 0.074], [0.177, 0.09], [0.168, 0.112], [0.142, 0.134], [0.1, 0.15], [0.05, 0.158], [0, 0.16]]), "bun"],
    ...[...[2, 5, 8, 11, 13, 15, 17, 20, 23, 26].map((i) => [i, i % 2 ? 0.112 : 0.138, i % 2 ? 0.1475 : 0.1365]), ...[4, 10, 18, 24].map((i) => [i, 0.06, 0.157])].map(
      ([i, size, y]): Bit => [ball(0.0055, 0.0045, 0.0085, HEART[i][0] * size, y, HEART[i][1] * size, 6), "seed"],
    ),
  ];
  for (const [form] of burger) form.rotateX(TIP).translate(0, 1.69, -0.012);

  const side = (y: number) => 0.124 - 0.3 * (y - 0.016);
  const cone: Bit[] = [
    [loft(SQUARE, [[0, 0], [0.16, 0], [0.166, 0.004], [0.166, 0.018], [0.16, 0.022], [0, 0.022]]), "orange"],
    ...([[0.016, 0.12, "orange"], [0.12, 0.215, "paper"], [0.215, 0.33, "orange"]] as const).map(([from, to, slot]): Bit => [loft(circle(20), [[side(from), from], [side(to), to]]), slot]),
    [loft(circle(20), [[side(0.33), 0.33], [0.026, 0.337], [0.018, 0.337], [0.014, 0.32], [0, 0.32]]), "orange"],
  ];
  for (const [form] of cone) form.translate(0, 1.675, -0.014);

  const duck: Bit[] = [
    [ball(0.132, 0.078, 0.162, 0, 1.728, -0.012, 18), "yellow"], [ball(0.05, 0.026, 0.06).rotateX(0.75).translate(0, 1.775, -0.158), "yellow"],
    ...BOTH.map((s): Bit => [ball(0.022, 0.04, 0.075).rotateX(0.25).translate(s * 0.125, 1.745, -0.03), "yellow"]),
    [ball(0.07, 0.068, 0.07, 0, 1.848, 0.062), "yellow"], [ball(0.036, 0.011, 0.036).rotateX(-0.12).translate(0, 1.842, 0.135), "orange"], [ball(0.03, 0.009, 0.028).rotateX(0.2).translate(0, 1.829, 0.128), "orange"],
    ...BOTH.map((s): Bit => [ball(0.011, 0.013, 0.007, s * 0.031, 1.866, 0.12, 8), "black"]),
  ];
  const propeller: Bit[] = [
    [loft(circle(8), [[0.006, 1.755], [0.006, 1.805]]).translate(0, 0, -0.014), "steel"], [ball(0.016, 0.014, 0.016, 0, 1.808, -0.014, 8), "yellow"],
    ...BOTH.map((s): Bit => [ball(0.07, 0.005, 0.032).rotateX(s * 0.6).translate(s * 0.074, 1.808, -0.014), s > 0 ? "red" : "yellow"]),
  ];
  const frog: Bit[] = [
    ...BOTH.flatMap((s): Bit[] => [
      [ball(0.05, 0.05, 0.046, s * 0.07, 1.785, 0.04), "green"], [ball(0.038, 0.038, 0.03, s * 0.073, 1.79, 0.064), "paper"], [ball(0.018, 0.022, 0.008, s * 0.071, 1.79, 0.09, 10), "black"],
      [ball(0.018, 0.012, 0.005).rotateY(s * 0.6).translate(s * 0.082, 1.695, reach([parts.beanie], new T.Vector3(s * 0.082, 1.695, 0), FRONT)), "pink"],
    ]),
    [stroke(parts.beanie, [[-0.06, 1.71], [-0.035, 1.69], [0, 1.684], [0.035, 1.69], [0.06, 1.71]], () => 0.0035), "black"],
  ];

  const U = 0.0088; // a pixel
  const pixels = (from: number, to: number, row: number, z: number, slot: string): Bit => [brick(from * U, to * U, 1.574 - (row + 1) * U, 1.574 - row * U, 0.12, z), slot];
  const pixel: Bit[] = [
    pixels(-14, 14, 0, 0.13, "black"),
    ...BOTH.flatMap((s): Bit[] => [
      ...[[1, 13], [1, 12], [2, 12], [2, 11], [3, 10], [4, 9]].map(([a, b], i) => pixels(s * a, s * b, i + 1, 0.13, "black")),
      [brick(s * 13 * U, s * 14 * U, 1.574 - U, 1.574, -0.03, 0.12), "black"],
    ]),
    ...[-11, 2].flatMap((x) => [[x + 1, 1], [x + 3, 1], [x + 2, 2], [x + 4, 2], [x + 3, 3], [x + 5, 3], [x + 4, 4]].map(([a, row]) => pixels(a, a + 1, row, 0.1312, "paper"))),
  ];
  const heart: Bit[] = [
    ...BOTH.flatMap((s): Bit[] => [
      ...([[[[0.047, 0], [0.049, 0.004], [0.047, 0.008], [0.04, 0.008], [0.039, 0.004]], "red"], [[[0.041, 0.004], [0.025, 0.007], [0, 0.008]], "wine"]] as [Pair[], string][]).map(([rings, slot]): Bit => [
        loft(HEART, rings).rotateX(Math.PI / 2).rotateZ(s * 0.12).rotateY(s * 0.14).translate(s * 0.054, 1.543, 0.117), slot,
      ]),
      [brick(s * 0.094, s * 0.1, 1.56, 1.567, -0.03, 0.108), "red"],
    ]),
    [brick(-0.014, 0.014, 1.557, 1.563, 0.118, 0.124), "red"],
  ];

  const moustache = BOTH.map((s): Bit => [
    stroke(parts.head, ([[0, 1.489], [0.018, 1.49], [0.038, 1.482], [0.057, 1.488], [0.064, 1.501], [0.055, 1.508], [0.05, 1.501]] as Pair[]).map(([x, y]) => [s * x, y]), (t) => 0.0068 * Math.sqrt(1 - t * 0.9) * (0.7 + 0.5 * Math.sin(Math.min(1, t * 2.2) * Math.PI)), 20), "black",
  ]);
  const nose = reach([parts.head], new T.Vector3(0, 1.51, 0), FRONT);
  const whiskers: Bit[] = [
    [ball(0.013, 0.0095, 0.007, 0, 1.51, nose), "pink"],
    ...BOTH.flatMap((s) => [0.012, 0, -0.012].map((y): Bit => [stroke(parts.head, [[s * 0.046, 1.494 + y * 0.5], [s * 0.07, 1.495 + y * 0.9], [s * 0.094, 1.494 + y * 1.6]], (t) => 0.0028 * (1.1 - t * 0.6), 6), "black"])),
  ];

  // Feathers of paper: seven long ones and short coloured ones over them, from an arm that goes up and out
  const FEATHERS = [[0.13, 0.12, 62, 0.19], [0.125, 0.115, 40, 0.225], [0.115, 0.1, 19, 0.23], [0.1, 0.085, -2, 0.215], [0.08, 0.06, -24, 0.19], [0.055, 0.035, -46, 0.16], [0.03, 0.01, -68, 0.125]];
  const feather = (s: number, [u, v, angle, long]: number[], layer: number) =>
    loft(circle(9), [[0, -0.0025], [1, 0], [0, 0.0025]]).scale(long / 2, 1, long * 0.2).translate(long / 2, 0, 0).rotateX(Math.PI / 2).rotateZ(T.MathUtils.degToRad(s > 0 ? angle : 180 - angle)).translate(s * u, v, layer)
      .rotateY(s * 0.3).translate(s * 0.03, 1.215, -0.128);
  const wings: Bit[] = BOTH.flatMap((s) => [
    [ball(0.022, 0.05, 0.03).rotateZ(s * -0.6).translate(s * 0.036, 1.205, -0.122), "paper"], [feather(s, [-0.02, -0.03, 48, 0.24], 0.004), "paper"],
    ...FEATHERS.map((f, i): Bit => [feather(s, f, -0.004 * i), "paper"]),
    ...FEATHERS.map(([u, v, angle, long], i): Bit => [feather(s, [u, v, angle, long * 0.5], -0.004 * i - 0.006), "extra"]),
  ]);

  const ring: Bit[] = [
    [new T.TubeGeometry(new T.CatmullRomCurve3(circle(12).map(([x, z]) => new T.Vector3(x * 0.232, 0.985, z * 0.195 - 0.005)), true), 24, 0.056, 9, true), "yellow"],
    [ball(0.045, 0.08, 0.047).rotateX(0.2).translate(0, 1.055, 0.21), "yellow"], [ball(0.066, 0.063, 0.066, 0, 1.145, 0.23), "yellow"], [ball(0.034, 0.012, 0.034, 0, 1.136, 0.3), "orange"],
    ...BOTH.map((s): Bit => [ball(0.0105, 0.013, 0.007, s * 0.03, 1.163, 0.285, 8), "black"]),
    [ball(0.034, 0.02, 0.05).rotateX(0.8).translate(0, 1.04, -0.225), "yellow"],
  ];

  /* The two that go over the whole head: whoever wears one has no hair, face or glasses on the outside */
  const front = (form: T.BufferGeometry, x: number, y: number) => reach([{ position: form.attributes.position.array as Float32Array, index: form.index!.array as Uint16Array }], new T.Vector3(x, y, 0), FRONT);
  const block = circle(16).map(([x, z]): Pair => [x / (Math.abs(x) ** 3.4 + Math.abs(z) ** 3.4) ** (1 / 3.4), z / (Math.abs(x) ** 3.4 + Math.abs(z) ** 3.4) ** (1 / 3.4)]);
  const skull = loft(block, [[0, 1.408], [0.092, 1.409], [0.115, 1.42], [0.123, 1.45], [0.128, 1.5], [0.137, 1.56], [0.143, 1.62], [0.137, 1.715]]).scale(1.02, 1, 1.12).translate(0, 0, -0.014);
  const bluehead: Bit[] = [
    [skull, "blue"],
    ...BOTH.flatMap((s): Bit[] => [
      [ball(0.03, 0.026, 0.01, s * 0.054, 1.566, front(skull, s * 0.054, 1.566), 8), "paper"], [ball(0.0125, 0.0145, 0.006, s * 0.05, 1.564, front(skull, s * 0.054, 1.566) + 0.008, 6), "black"],
      [new T.BoxGeometry(0.066, 0.015, 0.014).rotateZ(s * 0.05).translate(s * 0.056, 1.611 + (s > 0 ? 0.01 : 0), front(skull, s * 0.05, 1.611)), "deep"],
      [ball(0.016, 0.028, 0.012, s * 0.146, 1.56, -0.012, 6), "blue"],
    ]),
    [loft(circle(3), [[0.02, 0], [0.011, 0.05], [0, 0.056]]).scale(0.8, 1, 1.2).translate(0, 1.508, front(skull, 0, 1.52) - 0.002), "blue"],
    [new T.TubeGeometry(new T.CatmullRomCurve3([[-0.036, 1.468], [-0.01, 1.464], [0.022, 1.466], [0.038, 1.476]].map(([x, y]) => new T.Vector3(x, y, front(skull, x, y) + 0.001))), 6, 0.0038, 4), "soot"],
    [loft(block, [[0.13, -0.01], [0.148, 0], [0.144, 0.025], [0.115, 0.07], [0, 0.095]]).scale(1.02, 1, 1.12).rotateX(-0.13).translate(0, 1.69, -0.014), "deep"],
    // Spikes: a row over the forehead, and more behind it
    ...([[0.062, 0.12, 0.75, 0.1, -0.055, 1.715, 0.075], [0.062, 0.13, 0.65, 0.35, 0.02, 1.725, 0.08], [0.055, 0.12, 0.45, 0.8, 0.085, 1.7, 0.05], [0.055, 0.11, 0.45, -0.75, -0.105, 1.69, 0.03], [0.075, 0.15, 0, 0.25, 0.035, 1.735, -0.01], [0.07, 0.14, -0.1, -0.35, -0.045, 1.735, -0.03], [0.06, 0.13, -0.6, 0.6, 0.09, 1.7, -0.08], [0.07, 0.15, -0.85, 0, 0, 1.71, -0.1], [0.06, 0.12, -0.7, -0.7, -0.09, 1.69, -0.08], [0.06, 0.15, -2.85, 0.15, 0.085, 1.705, -0.14], [0.065, 0.17, -2.85, 0, 0, 1.705, -0.15], [0.06, 0.15, -2.85, -0.15, -0.085, 1.705, -0.14]]).map(([wide, long, x, z, ...at]): Bit => [spike(wide, long, x, z, at as [number, number, number], 5), "deep"]),
  ];
  const tv: Bit[] = [
    [loft(SQUARE, [[0, 1.41], [0.155, 1.41], [0.166, 1.42], [0.166, 1.73], [0.155, 1.742], [0, 1.742]]).scale(1.08, 1, 0.92).translate(0, 0, -0.014), "shell"],
    [loft(SQUARE, [[0.12, 0], [0.12, 0.01], [0.108, 0.018], [0, 0.021]]).scale(1.02, 1, 0.98).rotateX(Math.PI / 2).translate(-0.028, 1.583, 0.134), "glass"],
    ...BOTH.map((s): Bit => [brick(-0.028 + s * 0.045 - 0.013, -0.028 + s * 0.045 + 0.013, 1.592, 1.636, 0.15, 0.157), "paper"]),
    [new T.TubeGeometry(new T.CatmullRomCurve3([[-0.05, 1.54], [-0.028, 1.529], [0, 1.529], [0.022, 1.54]].map(([x, y]) => new T.Vector3(x - 0.014, y, 0.154))), 8, 0.006, 4), "paper"],
    ...[1.66, 1.6].map((y): Bit => [loft(circle(8), [[0.018, 0], [0.016, 0.014], [0, 0.015]]).rotateX(Math.PI / 2).translate(0.133, y, 0.134), "orange"]), ...[1.53, 1.51, 1.49].map((y): Bit => [brick(0.115, 0.15, y, y + 0.008, 0.13, 0.142), "soot"]),
    ...BOTH.flatMap((s): Bit[] => [[loft(circle(5), [[0.005, 0], [0.004, 0.2]]).rotateZ(-s * 0.55).translate(s * 0.01, 1.74, -0.03), "steel"], [ball(0.013, 0.013, 0.013, s * 0.115, 1.91, -0.03, 6), "red"]]), [ball(0.04, 0.02, 0.04, 0, 1.742, -0.03, 8), "soot"],
  ];

  /* What sits on a head: from 1.69 up */
  const raccoon: Bit[] = [
    [ball(0.148, 0.122, 0.146, 0, 1.79, -0.014, 12), "fur"], [ball(0.1, 0.085, 0.05, 0, 1.755, 0.095, 8), "paper"],
    ...BOTH.flatMap((s): Bit[] => [
      [ball(0.036, 0.036, 0.018, s * 0.082, 1.905, 0, 6), "fur"], [ball(0.021, 0.021, 0.01, s * 0.082, 1.903, 0.014, 6), "soot"],
      [ball(0.046, 0.032, 0.02, 0, 0, 0, 8).rotateZ(s * 0.45).rotateY(s * 0.42).translate(s * 0.058, 1.825, 0.112), "soot"], [ball(0.014, 0.0155, 0.008, s * 0.048, 1.83, 0.135, 6), "paper"], [ball(0.0085, 0.01, 0.006, s * 0.046, 1.829, 0.1415, 6), "black"],
      [ball(0.03, 0.022, 0.034, s * 0.06, 1.692, 0.105, 6), "soot"],
    ]),
    [ball(0.034, 0.024, 0.026, 0, 1.797, 0.132, 6), "paper"], [ball(0.014, 0.01, 0.01, 0, 1.806, 0.157, 6), "black"],
    ...[0, 1, 2, 3, 4].map((i): Bit => [ball(0.046 - i * 0.003, 0.034, 0.046 - i * 0.003, 0.09 + 0.028 * i - 0.004 * i * i, 1.735 - 0.047 * i, -0.13 - 0.008 * i, 6), i % 2 ? "soot" : "fur"]),
  ];
  const tabby = { body: "orange", dark: "crust" };
  const loaf: Bit[] = [
    [ball(0.112, 0.075, 0.155, 0, 1.748, -0.035, 12), tabby.body], [ball(0.074, 0.062, 0.064, 0, 1.815, 0.088, 10), tabby.body],
    ...BOTH.flatMap((s): Bit[] => [
      [spike(0.027, 0.052, 0.1, s * 0.3, [s * 0.043, 1.855, 0.085], 4), tabby.body], [ball(0.022, 0.016, 0.014, s * 0.015, 1.797, 0.147, 6), "paper"],
      [new T.TubeGeometry(new T.CatmullRomCurve3([[0.014, 1.822], [0.026, 1.814], [0.04, 1.823]].map(([x, y]) => new T.Vector3(s * x, y, 0.151 - Math.abs(x) * 0.28))), 4, 0.0032, 3), "black"],
      [ball(0.028, 0.018, 0.03, s * 0.035, 1.7, 0.105, 6), "paper"],
    ]),
    [ball(0.0075, 0.0055, 0.006, 0, 1.808, 0.156, 6), "pink"],
    ...[0.02, -0.045, -0.11].map((z): Bit => [new T.TorusGeometry(1, 0.05, 3, 8, 1.9).rotateZ(Math.PI / 2 - 0.95).scale(0.111 * Math.sqrt(1 - ((z + 0.035) / 0.16) ** 2), 0.075 * Math.sqrt(1 - ((z + 0.035) / 0.16) ** 2), 0.12).translate(0, 1.748, z), tabby.dark]),
    [horn([[0.03, 1.73, -0.18], [0.1, 1.71, -0.17], [0.135, 1.705, -0.08], [0.13, 1.705, 0.02]], (t) => 0.021 * (1 - t * 0.25), 8, 6), tabby.dark], [ball(0.02, 0.02, 0.026, 0.13, 1.705, 0.02, 6), "paper"],
  ];
  const lights: Bit[] = [
    [loft(SQUARE, [[0.074, 1.69], [0.074, 2.022], [0.068, 2.03], [0, 2.03]]).translate(0, 0, -0.014), "soot"],
    ...(["red", "yellow", "green"] as const).flatMap((slot, i): Bit[] => [
      [ball(0.041, 0.041, 0.016, 0, 1.97 - i * 0.104, 0.06, 10), slot], [new T.CylinderGeometry(0.05, 0.05, 0.05, 10, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, 1.97 - i * 0.104, 0.083), "soot"], [new T.CylinderGeometry(0.045, 0.045, 0.05, 10, 1, true, Math.PI / 2, Math.PI).scale(-1, 1, 1).rotateX(Math.PI / 2).translate(0, 1.97 - i * 0.104, 0.083), "soot"],
    ]),
  ];
  const plunger: Bit[] = [
    [loft(circle(16), [[0, 1.69], [0.128, 1.686], [0.137, 1.692], [0.136, 1.705], [0.125, 1.728], [0.12, 1.75], [0.1, 1.785], [0.06, 1.805], [0.03, 1.812], [0.026, 1.835], [0, 1.836]]), "red"],
    [loft(circle(8), [[0.0145, 1.82], [0.0145, 2.03], [0.011, 2.042], [0, 2.045]]), "wood"],
  ];
  for (const [form] of plunger) form.translate(0, -1.69, 0).rotateZ(-0.1).rotateX(-0.06).translate(0, 1.69, -0.014);

  const googly: Bit[] = BOTH.flatMap((s): Bit[] => [
    [ball(0.046, 0.046, 0.017, s * 0.05, 1.553, 0.13, 10), "paper"], [new T.TorusGeometry(0.046, 0.0035, 3, 14).translate(s * 0.05, 1.553, 0.13), "soot"],
    [ball(0.021, 0.021, 0.006, s * 0.05 + (s > 0 ? 0.012 : 0.014), s > 0 ? 1.538 : 1.569, 0.1435, 8), "black"], [brick(s * 0.094, s * 0.1, 1.556, 1.562, -0.03, 0.128), "soot"],
  ]);

  /* What goes on the back: it touches the back at -0.112 */
  const sax: Bit[] = [
    [horn([[-0.135, 1.375, -0.165], [-0.105, 1.392, -0.17], [-0.07, 1.36, -0.165], [-0.02, 1.24, -0.158], [0.035, 1.1, -0.158], [0.062, 1.02, -0.162], [0.1, 0.985, -0.166], [0.138, 1.012, -0.17], [0.142, 1.07, -0.176], [0.138, 1.14, -0.19], [0.14, 1.19, -0.212]], (t) => (t < 0.72 ? 0.011 + 0.029 * t : 0.032 + 0.9 * (t - 0.72) ** 2), 24, 8), "gold"],
    [ball(0.012, 0.024, 0.012, 0, 0, 0, 6).rotateZ(1.2).translate(-0.147, 1.368, -0.165), "black"], [loft(circle(8), [[0.088, 0], [0, 0.004]]).rotateX(-0.41).translate(0.139, 1.174, -0.205), "black"],
    ...[0, 1, 2, 3, 4].map((i): Bit => [ball(0.0115, 0.0115, 0.007, -0.028 + i * 0.0145, 1.255 - i * 0.037, -0.18 - i * 0.002, 6), "paper"]),
  ];
  const chocolate: Bit[] = [
    [brick(-0.105, 0.105, 1.0, 1.37, -0.16, -0.112), "choco"],
    ...[0, 1].flatMap((row) => [-1, 0, 1].map((c): Bit => [loft(SQUARE.filter((_, i) => i % 2 === 0), [[0.032, 0], [0.026, 0.014], [0, 0.014]]).rotateX(-Math.PI / 2).scale(1, 1.15, 1).translate(c * 0.067, 1.322 - row * 0.082, -0.159), "choco"])),
    [brick(-0.112, 0.112, 0.985, 1.195, -0.17, -0.109), "wine"], [brick(-0.1105, 0.1105, 1.19, 1.212, -0.1655, -0.1105), "steel"], [brick(-0.114, 0.114, 1.04, 1.13, -0.172, -0.115), "yellow"],
    [loft(HEART, [[0.032, 0], [0.028, 0.006], [0, 0.008]]).rotateX(-Math.PI / 2).rotateZ(Math.PI).translate(0, 1.083, -0.171), "wine"],
  ];
  const croissant: Bit[] = [
    [horn([[-0.2, 1.06, -0.165], [-0.165, 1.16, -0.18], [-0.08, 1.235, -0.196], [0, 1.255, -0.2], [0.08, 1.235, -0.196], [0.165, 1.16, -0.18], [0.2, 1.06, -0.165]], (t) => 0.086 * Math.sin(Math.PI * (0.06 + 0.88 * t)) ** 0.75 * (0.86 + 0.2 * Math.abs(Math.sin(t * 7 * Math.PI))), 28, 8), "bun"],
    ...[1, 2, 3, 4, 5, 6].map((i): Bit => {
      const a = (i / 7 - 0.5) * 2.1;
      const r = 0.0905 * Math.sin(Math.PI * (0.06 + 0.88 * (i / 7))) ** 0.75 * 0.86;
      return [new T.TorusGeometry(r, 0.007, 3, 7).rotateY(Math.PI / 2).rotateZ(-a * 0.92).translate(Math.sin(a) * 0.194, 1.255 - (1 - Math.cos(a)) * 0.215, -0.2 + (1 - Math.cos(a)) * 0.05), "crust"];
    }),
  ];
  const bigburger: Bit[] = [
    ...([[[[0, 0], [0.13, 0], [0.15, 0.012], [0.152, 0.04], [0.145, 0.056]], "bun"], [[[0.13, 0.05], [0.158, 0.056], [0.162, 0.075], [0.155, 0.094], [0.13, 0.096]], "patty"], [[[0.12, 0.092], [0.166, 0.094], [0.12, 0.104]], "cheese"], [[[0.12, 0.1], [0.158, 0.11], [0.12, 0.122]], "red"], [[[0.12, 0.12], [0.17, 0.118], [0.172, 0.13], [0.12, 0.134]], "leaf"], [[[0.13, 0.13], [0.154, 0.134], [0.158, 0.156], [0.146, 0.2], [0.115, 0.236], [0.065, 0.256], [0, 0.262]], "bun"]] as [Pair[], string][]).map(([rings, slot]): Bit => [loft(slot === "leaf" ? circle(24).map(([x, z], i): Pair => [x * (1 + (i % 2) * 0.05), z * (1 + (i % 2) * 0.05)]) : circle(16), rings), slot]),
    ...[[0.1, 0.24, 0.3], [0.115, 0.225, -0.5], [0.12, 0.222, 1.1], [0.06, 0.258, -1.4], [0.13, 0.21, 0.35], [0.05, 0.259, 0.5]].map(([out, y, a]): Bit => [ball(0.006, 0.0055, 0.011, Math.sin(a) * out, y, -Math.cos(a) * out, 6), "seed"]),
  ];
  for (const [form] of bigburger) {
    form.scale(1.14, 1.12, 0.95).translate(0, 1.045, -0.25);
    const at = form.attributes.position;
    for (let i = 0; i < at.count; i++) if (at.getZ(i) > -0.112) at.setZ(i, -0.112); // flat where it lies on the back
  }

  const head = bone("head");
  return {
    ...Object.fromEntries(Object.entries({ burger, cone, duck, frog, bluehead, tv, raccoon, loaf, lights, plunger, pixel, heart, googly, moustache, whiskers }).map(([name, bits]) => [name, join(slots, head, bits)])),
    propeller: join(slots, bone("spin"), propeller), ...Object.fromEntries(Object.entries({ wings, sax, chocolate, croissant, bigburger }).map(([name, bits]) => [name, join(slots, bone("load"), bits)])), ring: join(slots, bone("spine"), ring),
  };
}

/** Where something lies on them at `p`, out of the body: no further, or it would lie on a hood. */
function lay(top: Part[], p: T.Vector3, much: number) {
  const d = new T.Vector3(Math.sign(p.x) * Math.max(0, Math.abs(p.x) - 0.1), Math.max(0, p.y - 1.3), p.z).normalize();
  const from = p.clone().addScaledVector(d, -0.13);
  return { d, at: from.addScaledVector(d, Math.min(0.165, reach(top, from, d) || 0.13) + much) };
}

/** A strap from their right shoulder to their left side and back up, on whatever top they wear. */
export function sling(top: Part[], slots: string[], bone: number) {
  const path = new T.CatmullRomCurve3([[-0.09, 1.385, 0], [-0.07, 1.33, 0.09], [0, 1.22, 0.12], [0.09, 1.11, 0.11], [0.15, 1.05, 0], [0.09, 1.11, -0.1], [0, 1.22, -0.11], [-0.07, 1.33, -0.09]].map(([x, y, z]) => new T.Vector3(x, y, z)), true);
  const steps = 32;
  const at = Array.from({ length: steps }, (_, i) => {
    const { d, at } = lay(top, path.getPointAt(i / steps), 0.004);
    const across = d.cross(path.getTangentAt(i / steps)).normalize().multiplyScalar(0.015);
    return [...at.clone().add(across), ...at.sub(across)];
  }).flat();
  const form = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(at, 3));
  form.setIndex(Array.from({ length: steps }, (_, i) => [0, 1, 3, 0, 3, 2].map((v) => (i * 2 + v) % (steps * 2))).flat());
  form.computeVertexNormals();
  return join(slots, bone, [[form, "extra"]]);
}

/** A fat chain with a star, lying on whatever top they wear. */
export function chain(top: Part[], slots: string[], bone: number) {
  const half = [[0.055, 1.235, 0.12], [0.088, 1.325, 0.08], [0.088, 1.385, 0], [0.06, 1.385, -0.08]];
  const path = new T.CatmullRomCurve3([[0, 1.195, 0.13], ...half, [0, 1.37, -0.11], ...half.map(([x, y, z]) => [-x, y, z]).reverse()].map(([x, y, z]) => new T.Vector3(x, y, z)), true);
  const links = 22;
  const bits = Array.from({ length: links }, (_, i): Bit => {
    const t = path.getTangentAt(i / links);
    const { d, at } = lay(top, path.getPointAt(i / links), 0.007);
    const across = d.clone().cross(t).normalize();
    const turned = new T.Matrix4().makeBasis(t, across, t.clone().cross(across)).setPosition(at);
    return [new T.TorusGeometry(0.0145, 0.0068, 5, 8).scale(1.35, 1, 1).rotateX(i % 2 ? 0.55 : -0.55).applyMatrix4(turned), "gold"];
  });
  const star = lay(top, new T.Vector3(0, 1.13, 0.13), 0.004).at;
  bits.push([loft(STAR, [[0.06, 0], [0.062, 0.003], [0.059, 0.009], [0, 0.021]]).rotateX(Math.PI / 2).translate(star.x, star.y, star.z), "gold"]);
  return join(slots, bone, bits);
}
