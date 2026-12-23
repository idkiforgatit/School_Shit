// The building without its furniture: walls with real windows and doors in them, and the roof.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { clipped } from "./foliage";
import { add, ball, block, box, COLOR, drawn, group, matte, merge, rod, type Vec3, wedge } from "./kit";
import { DOOR_TREES, HALL, type Hole, HOUSE, OUTER, TALL } from "./plan";

const { cream, teal, coral, yellow, dark, plum } = COLOR;
const BRICK = "brick #b9664f";
const STONE = "stone #a08a7c";
const TRIM = "stone #efe2cc"; // the pale stone round windows and doors
const SLATE = "slate #3f7a82";
const BRASS = "metal #d0a04a";
const LEAF = 2.3; // how high doors are; the rest of their opening is glazed

/** Materials that many meshes share. `inside` and `outside` get their own light, `glass` is in the windows, `panes` are lit windows seen from afar, `lamps` the lamps outside and `bulbs` the ones inside. */
export type Paints = Record<"inside" | "outside" | "glass", T.MeshStandardMaterial> & Record<"panes" | "lamps" | "bulbs", T.MeshBasicMaterial>;

/** The four walls round a room, seen from inside. */
export type Sides = Record<"back" | "front" | "left" | "right", T.Object3D>;

type Layer = [low: number, high: number, back: number, front: number, color: string];
const room = (thick: number, wall: string, panel: string, rail: number): Layer[] => [
  [0, TALL, -thick / 2, 0, `wall ${wall}`],
  [0, rail, 0, 0.012, panel],
  [rail, rail + 0.05, 0, 0.034, cream],
  [TALL - 0.1, TALL, 0, 0.035, cream],
  [0, 0.12, 0.012, 0.026, dark],
  [TALL, TALL + 0.03, -thick / 2, 0.04, cream],
];
const facade = (thick: number): Layer[] => [
  [0, TALL, -thick / 2, 0, BRICK],
  [0, 0.42, 0, 0.05, STONE],
  [0.42, 0.48, 0, 0.07, TRIM],
  [TALL - 0.34, TALL - 0.24, 0, 0.05, TRIM],
  [TALL, TALL + 0.03, -thick / 2, 0, cream],
];

/** A strip of wall between two heights as rectangles round the holes. */
function around([from, to]: [number, number], low: number, high: number, holes: Hole[]) {
  const edges = [from, to, ...holes.flatMap((h) => [h.x - h.width / 2, h.x + h.width / 2])].sort((a, b) => a - b);
  const parts: [x0: number, x1: number, y0: number, y1: number][] = [];
  for (const [i, x1] of edges.entries()) {
    const x0 = edges[i - 1];
    if (!i || x1 - x0 < 0.001) continue;
    const hole = holes.find((h) => Math.abs(h.x - (x0 + x1) / 2) < h.width / 2);
    if (!hole) parts.push([x0, x1, low, high]);
    else {
      if (hole.low > low) parts.push([x0, x1, low, Math.min(high, hole.low)]);
      if (hole.high < high) parts.push([x0, x1, Math.max(low, hole.high), high]);
    }
  }
  return parts;
}

function layers(to: T.Object3D, span: [number, number], holes: Hole[], all: Layer[]) {
  for (const [low, high, back, front, color] of all)
    for (const [x0, x1, y0, y1] of around(span, low, high, holes))
      block(to, [x1 - x0, y1 - y0, front - back], color, [(x0 + x1) / 2, (y0 + y1) / 2, (back + front) / 2]);
}

/** Upright mouldings that turn the lower part of a wall into panels. */
function mouldings(to: T.Object3D, [from, till]: [number, number], holes: Hole[], color: string, rail: number) {
  const count = Math.round((till - from) / 0.64);
  for (let i = 1; i < count; i++) {
    const x = from + ((till - from) * i) / count;
    if (!holes.some((h) => h.low < rail && Math.abs(h.x - x) < h.width / 2 + 0.2)) block(to, [0.05, rail - 0.12, 0.012], color, [x, 0.12 + (rail - 0.12) / 2, 0.018]);
  }
}

/** The frame and bars of a window, `z` being the middle of the wall. */
function bars(to: T.Object3D, { x, width, low, high }: Hole, z: number, deep: number, shape: typeof box = box) {
  const panes = Math.max(2, Math.round(width / 0.92));
  for (let i = 0; i <= panes; i++) {
    const edge = i % panes === 0;
    const w = edge ? 0.09 : 0.055;
    const at = (i / panes - 0.5) * width;
    shape(to, [w, high - low, edge ? deep : 0.07], cream, [x + at - Math.sign(at) * (edge ? w / 2 : 0), (low + high) / 2, z], 0);
  }
  for (const [y, h, d] of [[low + 0.045, 0.09, deep], [high - 0.045, 0.09, deep], [high - (high - low) * 0.27, 0.05, 0.07]])
    shape(to, [width, h, d], cream, [x, y, z], 0);
}

export type Wall = ReturnType<typeof buildWall>;

/**
 * A wall with holes in it. Hang things on `inner` and `outer`, the two faces: x runs along the wall, y up and z away
 * from it. Call `finish` when it is full. `shade` gets its shape once more, to cast its shadow also while it is hidden.
 */
export function buildWall(
  to: T.Object3D,
  shade: T.Object3D,
  o: { x: number; z: number; turn: number; span: [number, number]; thick: number; holes: Hole[]; hall?: boolean },
) {
  const whole = group(to, [o.x, 0, o.z], o.turn);
  const inner = group(whole, [0, 0, 0]);
  const outer = group(whole, [0, 0, -o.thick], Math.PI);
  const swap = o.holes.map((h) => ({ ...h, x: -h.x }));
  const corner = o.hall || Math.abs(Math.sin(o.turn)) > 0.5 ? 0 : OUTER; // the long walls close the corners
  const behind: [number, number] = [-o.span[1] - corner, -o.span[0] + corner];
  layers(inner, o.span, o.holes, room(o.thick, COLOR.wall, plum, 0.9));
  mouldings(inner, o.span, o.holes, plum, 0.9);
  layers(outer, behind, swap, o.hall ? room(o.thick, "#e6bd92", teal, 1.1) : facade(o.thick));
  if (o.hall) mouldings(outer, behind, swap, teal, 1.1);
  else for (const x of behind) rod(outer, 0.05, TALL, "dull #6b5a5c", [x - Math.sign(x) * 0.3, TALL / 2, 0.09]); // drainpipes

  const cast = group(shade, [o.x, 0, o.z], o.turn); // a little thinner, or the wall would lie half in its own shadow
  layers(cast, [o.span[0] - corner, o.span[1] + corner], o.holes, [[0, TALL, 0.04 - o.thick, -0.04, dark]]);

  const panes: T.BufferGeometry[] = [];
  const glaze = ({ x, width, low, high }: Hole) => void (o.hall || panes.push(new T.PlaneGeometry(width, high - low).rotateY(Math.PI).translate(x, (low + high) / 2, -o.thick / 2)));
  const leaves: { hinge: T.Object3D; open: number }[] = [];
  for (const hole of o.holes) {
    const { x, width, low, high } = hole;
    const middle = -o.thick / 2;
    if (hole.kind === "window") {
      bars(inner, hole, middle, o.thick + 0.06);
      bars(cast, hole, middle, 0.06, block);
      glaze(hole);
      box(inner, [width + 0.24, 0.05, 0.2], cream, [x, low - 0.01, 0.08], 0.012);
      box(outer, [width + 0.3, 0.09, 0.2], TRIM, [-x, low - 0.045, 0.06], 0.012);
      box(outer, [width + 0.4, 0.2, 0.1], TRIM, [-x, high + 0.1, 0.02], 0.01);
    } else {
      const deep = o.thick + 0.08;
      for (const s of [-1, 1]) box(inner, [0.09, high, deep], cream, [x + s * (width / 2 - 0.045), high / 2, middle], 0);
      box(inner, [width, 0.09, deep], cream, [x, high - 0.045, middle], 0);
      for (const face of [inner, outer]) {
        const side = face === inner ? x : -x;
        for (const s of [-1, 1]) box(face, [0.14, high + 0.07, 0.05], cream, [side + s * (width / 2 + 0.05), (high + 0.07) / 2, 0.025], 0);
        box(face, [width + 0.34, 0.16, 0.07], cream, [side, high + 0.08, 0.035], 0);
      }
    }
    if (hole.kind === "door") {
      if (high > LEAF + 0.3) {
        const above = { ...hole, low: LEAF + 0.02 };
        bars(inner, above, middle, o.thick);
        glaze(above);
      }
      for (const s of [-1, 1]) {
        const hinge = group(whole, [x + s * (width / 2 - 0.1), 0, middle]);
        leaf(hinge, width / 2 - 0.11, -s);
        leaves.push({ hinge, open: s });
      }
    }
  }
  return {
    whole, inner, outer, leaves, holes: o.holes,
    finish(paints: Paints) {
      if (panes.length) add(whole, mergeGeometries(panes), paints.glass, [0, 0, 0]).castShadow = false;
      merge(inner, paints.inside).castShadow = false; // `shade` does it for the wall, and what stands against it hardly shows one
      merge(outer, o.hall ? paints.inside : paints.outside).castShadow = Boolean(o.hall);
      for (const { hinge } of leaves) merge(hinge, paints.inside);
    },
  };
}

/** Half of a glazed double door, from its hinge at x = 0 towards `way`. */
function leaf(to: T.Object3D, wide: number, way: number) {
  const x = (part: number) => way * wide * part;
  const teal = `gloss ${COLOR.teal}`;
  for (const at of [0.07, 0.93]) box(to, [0.12, LEAF, 0.05], teal, [x(at), LEAF / 2, 0], 0);
  for (const [y, h] of [[0.3, 0.6], [LEAF - 0.07, 0.14], [1.45, 0.05]]) box(to, [wide * 0.9, h, y < 1 ? 0.045 : 0.05], teal, [x(0.5), y, 0], 0);
  box(to, [wide * 0.62, 0.34, 0.06], "gloss #38929a", [x(0.5), 0.32, 0], 0.01);
  for (const z of [-0.06, 0.06]) rod(to, 0.015, 0.34, BRASS, [x(0.92), 1.08, z]);
}

/** A board with a word on it. */
export function sign(to: T.Object3D, word: string, font: string, [w, h]: [number, number], at: Vec3, colors: [back: string, ink: string, edge: string]) {
  const s = group(to, at);
  const picture = drawn(Math.round((512 * w) / h / 4) * 2, 256, (g) => {
    g.fillStyle = colors[0];
    g.fillRect(0, 0, g.canvas.width, 256);
    g.fillStyle = colors[1];
    g.font = `700 176px ${font}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(word, g.canvas.width / 2, 138);
  });
  box(s, [w + 0.12, h + 0.12, 0.06], colors[2], [0, 0, 0], 0.02);
  add(s, new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: picture, roughness: 0.9 }), [0, 0, 0.034]).castShadow = false;
}

const PITCH = 2.9; // how high the roof is
const OVER = 0.55; // how far it sticks out

/** The roof, the gable over the entrance with a clock, and the bell tower. */
export function buildRoof(to: T.Object3D, paints: Paints) {
  const roof = group(to, [0, 0, 0]);
  const glass = group(roof, [0, 0, 0]); // windows that light up at night
  const [w, d] = [HOUSE.x1 - HOUSE.x0 + OUTER * 2, HOUSE.z1 - HOUSE.z0 + OUTER * 2];
  const x = (HOUSE.x0 + HOUSE.x1) / 2;

  box(roof, [w + OVER * 2, 0.12, d + OVER * 2], cream, [x, TALL + 0.09, 0], 0);
  slopes(roof, x, w + OVER * 2, d + OVER * 2, PITCH, TALL + 0.15);
  for (const s of [-1, 1]) rod(roof, 0.075, w + OVER * 2, "dull #6b5a5c", [x, TALL + 0.13, s * (d / 2 + OVER + 0.06)]).rotation.z = Math.PI / 2; // gutters
  wedge(roof, [w, PITCH - 0.25, d - 0.5], BRICK, [x, TALL + 0.15 + (PITCH - 0.25) / 2, 0]);
  for (const s of [-1, 1]) {
    const end = x + s * (w / 2 + 0.02);
    rod(roof, 0.62, 0.06, cream, [end, TALL + 1.15, 0], 0.62, 12).rotation.z = Math.PI / 2;
    rod(glass, 0.48, 0.08, "#ffffff", [end, TALL + 1.15, 0], 0.48, 12).rotation.z = Math.PI / 2;
    box(roof, [0.1, 0.06, 0.96], cream, [end + s * 0.02, TALL + 1.15, 0], 0);
    box(roof, [0.1, 0.96, 0.06], cream, [end + s * 0.02, TALL + 1.15, 0], 0);
  }
  for (const [at, s] of [[-3.7, 1], [1.8, 1], [16, 1], [-2.6, -1], [4.6, -1], [13.4, -1], [18.4, -1]]) dormer(roof, glass, at, s);
  const chimney = group(roof, [19.2, TALL + 2.6, -1.2]);
  box(chimney, [0.8, 2.6, 0.8], BRICK, [0, 0, 0], 0);
  box(chimney, [0.98, 0.16, 0.98], TRIM, [0, 1.3, 0], 0);
  for (const s of [-1, 1]) rod(chimney, 0.14, 0.34, "stone #a9523f", [s * 0.2, 1.52, 0], 0.12, 6);

  // The entrance: a gable with a clock
  const front = group(roof, [HALL.x, TALL, HOUSE.z1 + OUTER]);
  const gable = group(front, [0, 1.02, -2], Math.PI / 2);
  wedge(gable, [5.4, 1.9, 4.6], BRICK, [0, 0, 0]);
  for (const s of [-1, 1]) {
    const slope = Math.atan2(1.9, 2.3);
    const long = Math.hypot(1.9, 2.3) + 0.45;
    const side = group(front, [s * 1.3, 1.0, 0]);
    side.rotation.z = -s * slope;
    block(side, [long, 0.12, 6.2], SLATE, [0, 0.1, -2.45]);
    box(side, [long, 0.2, 0.12], cream, [0, 0.06, 0.68], 0);
  }
  const clock = group(front, [0, 0.72, 0.75]);
  for (const [radius, deep, color] of [[0.5, 0.1, cream], [0.41, 0.14, "#fdf4df"], [0.04, 0.2, dark]] as const)
    rod(clock, radius, deep, color, [0, 0, 0], radius, 12).rotation.x = Math.PI / 2;
  for (let i = 0; i < 12; i++) box(clock, [0.03, 0.03, 0.02], dark, [Math.sin((i * Math.PI) / 6) * 0.34, Math.cos((i * Math.PI) / 6) * 0.34, 0.07], 0);
  const ink = matte(dark, { roughness: 0.4 });
  const [small, big] = [0.2, 0.3].map((long) => {
    const hand = group(clock, [0, 0, 0.08]);
    box(hand, [0.045, long, 0.02], ink, [0, long / 2, 0], 0);
    return hand;
  });

  // The bell tower
  const tower = group(roof, [HALL.x, TALL + 0.8, 2.6]);
  box(tower, [2, 2.3, 2], BRICK, [0, 1.1, 0], 0);
  box(tower, [2.24, 0.14, 2.24], TRIM, [0, 2.3, 0], 0);
  for (const a of [-1, 1]) for (const b of [-1, 1]) box(tower, [0.2, 1.15, 0.2], cream, [a * 0.82, 2.94, b * 0.82], 0);
  box(tower, [1.7, 0.42, 1.7], cream, [0, 2.55, 0], 0);
  box(tower, [2.24, 0.14, 2.24], cream, [0, 3.55, 0], 0);
  const bell = [[0.4, 0], [0.37, 0.06], [0.28, 0.2], [0.24, 0.38], [0.16, 0.5], [0, 0.54]].map(([r, y]) => new T.Vector2(r, y));
  add(tower, new T.LatheGeometry(bell, 24), BRASS, [0, 2.84, 0]);
  rod(tower, 1.72, 1.35, SLATE, [0, 4.28, 0], 0.03, 4).rotation.y = Math.PI / 4;
  rod(tower, 0.03, 0.5, BRASS, [0, 5.15, 0]);
  ball(tower, 0.1, BRASS, [0, 5.42, 0]);

  merge(glass, paints.panes).castShadow = false;
  merge(roof, paints.outside);
  return {
    roof,
    /** Sets the clock over the entrance. */
    setClock(hour: number) {
      small.rotation.z = (-hour / 6) * Math.PI;
      big.rotation.z = -hour * 2 * Math.PI;
    },
  };
}

/** The two slated sides of a roof whose ridge runs along x. */
function slopes(to: T.Object3D, x: number, w: number, d: number, h: number, y: number) {
  const long = Math.hypot(h, d / 2);
  for (const s of [-1, 1]) {
    const side = new T.PlaneGeometry(w, long).rotateX(-Math.PI / 2).toNonIndexed();
    const { uv } = side.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, (1 - uv.getY(i)) * long); // the rows run down to the gutter
    side.userData.metres = true;
    const tilted = group(to, [x, y + h / 2 + 0.05, (s * d) / 4], s > 0 ? 0 : Math.PI);
    add(tilted, side, SLATE, [0, 0, 0]).rotation.x = Math.atan2(h, d / 2);
    block(tilted, [w, 0.07, long], cream, [0, -0.045, 0]).rotation.x = Math.atan2(h, d / 2);
  }
  rod(to, 0.13, w + 0.04, "slate #35676f", [x, y + h + 0.03, 0]).rotation.z = Math.PI / 2;
}

/** A small window with its own roof, on the street side (1) or the yard side (-1). */
function dormer(to: T.Object3D, glass: T.Object3D, x: number, side: number) {
  const place: [Vec3, number] = [[x, TALL + 1.02, side * 4.5], side > 0 ? 0 : Math.PI];
  const d = group(to, ...place);
  box(d, [1.4, 1.2, 2.2], cream, [0, 0.35, -0.95], 0);
  box(d, [0.9, 0.8, 0.06], TRIM, [0, 0.38, 0.17], 0);
  box(group(glass, ...place), [0.76, 0.66, 0.06], "#ffffff", [0, 0.38, 0.19], 0);
  box(d, [0.05, 0.7, 0.06], cream, [0, 0.38, 0.21], 0);
  box(d, [0.8, 0.05, 0.06], cream, [0, 0.42, 0.21], 0);
  box(d, [1.1, 0.07, 0.16], cream, [0, -0.05, 0.22], 0);
  wedge(group(d, [0, 1.25, -1.05], Math.PI / 2), [2.7, 0.62, 1.8], SLATE, [0, 0, 0]);
}

/** What makes the front door the front door: pillars, a header with the name on it, lamps and two trees. */
export function entrance(outer: T.Object3D, font: string, paints: Paints) {
  const e = group(outer, [HALL.x, 0, 0]);
  const lamps = group(e, [0, 0, 0]);
  for (const s of [-1, 1]) {
    box(e, [0.56, 2.95, 0.5], BRICK, [s * 2, 1.47, 0.25], 0);
    box(e, [0.66, 0.42, 0.6], STONE, [s * 2, 0.21, 0.27], 0);
    box(e, [0.68, 0.12, 0.62], TRIM, [s * 2, 2.93, 0.27], 0.015);
    box(e, [0.12, 0.05, 0.3], dark, [s * 2, 2.1, 0.62], 0);
    box(e, [0.26, 0.05, 0.26], dark, [s * 2, 2.07, 0.72], 0);
    box(e, [0.26, 0.04, 0.26], dark, [s * 2, 1.74, 0.72], 0);
    box(lamps, [0.18, 0.28, 0.18], "#ffffff", [s * 2, 1.9, 0.72], 0);
    // Part of the wall, so they are gone with it when you look in from outside
    const tree = [s * DOOR_TREES.x, DOOR_TREES.z - OUTER] as const;
    rod(e, 0.3, 0.42, "stone #c8714c", [tree[0], 0.21, tree[1]], 0.36);
    rod(e, 0.33, 0.02, "soil #4a3326", [tree[0], 0.415, tree[1]]);
    clipped(e, [tree[0], 0.44, tree[1]], 0.48, 1.75);
  }
  merge(lamps, paints.lamps).castShadow = false;
  box(e, [4.7, 0.86, 0.6], cream, [0, 3.4, 0.3], 0);
  sign(e, "Recess", font, [3.3, 0.68], [0, 3.4, 0.62], [plum, "#ffe2a4", coral]);
  box(e, [2.1, 0.06, 0.95], "carpet #7a5138", [0, 0, 1.1], 0); // the doormat
}

/** A sunrise painted on the blank back wall of the classroom, for the yard to look at. */
export function mural(outer: T.Object3D, x: number) {
  const m = group(outer, [-x, 0.62, 0]);
  box(m, [8.6, 2.75, 0.04], cream, [0, 1.37, 0.02], 0);
  block(m, [8.36, 2.51, 0.02], "wall #8cc5cf", [0, 1.37, 0.04]);
  const half = (at: number, radius: number, color: string, z: number) => {
    add(m, new T.CircleGeometry(radius, 40, 0, Math.PI), `wall ${color}`, [at, 0.12, 0.05 + z]);
  };
  for (const [i, [radius, color]] of ([[2.3, coral], [1.9, "#f0a04b"], [1.45, yellow], [1, "#ffe2a4"]] as const).entries()) half(0.3, radius, color, 0.004 * (i + 1));
  half(-2.5, 1.55, teal, 0.024);
  half(2.95, 1.2, COLOR.purple, 0.024);
  half(-3.4, 0.75, "#58a85f", 0.03);
  half(1.75, 0.6, "#58a85f", 0.03);
  for (const [at, y, r] of [[-3.1, 2.2, 0.14], [-1.9, 2.42, 0.09], [2.6, 2.3, 0.13], [3.7, 2, 0.09], [3.4, 2.45, 0.07]]) add(m, new T.CircleGeometry(r, 5), `wall ${cream}`, [at, y, 0.056]);
}

/** The solid parts of the entrance, for walking. */
export const PILLARS = [-1, 1].map((s) => ({
  x0: HALL.x + s * 2 - 0.33, x1: HALL.x + s * 2 + 0.33, z0: HOUSE.z1 + OUTER, z1: HOUSE.z1 + OUTER + 0.6,
}));
