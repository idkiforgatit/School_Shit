// The building without its furniture: walls with windows and doors in them, floors, ceilings, the roof and the front door.
// What is more than boxes, like doors, dormers and the bell tower, comes from art/props/building.py.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { clipped, leafPaints } from "./foliage";
import { add, ball, block, box, COLOR, drawn, group, matte, merge, rod, seeded, type Vec3, wedge } from "./kit";
import { CLASS_X, DOOR_TREES, HALL, type Hole, HOUSE, INNER, OUTER, TALL } from "./plan";
import { prop } from "./props";
import { t } from "./say";

const { dark } = COLOR;
const CREAM = "gloss #e8dcc4"; // old paint on wood
const EAVE = "paint #d6c9ac";
const OAK = "wood #5b3c2a";
const BRICK = "brick #94664f";
const STONE = "stone #c3b498";
const SLATE = "slate #676b72";
const IRON = "dull #2b302f";
const BRASS = "metal #b08a45";
const CEILING = TALL - 0.03;
export const LEAF = 2.3; // how high doors are; the rest of their opening is glazed

/** Materials that many meshes share. `inside` and `outside` get their own light, `glass` is in the windows, `panes` are lit windows seen from afar, `lamps` glow at night and `bulbs` always. */
export type Paints = Record<"inside" | "outside" | "glass", T.MeshStandardMaterial> & Record<"panes" | "lamps" | "bulbs", T.MeshBasicMaterial>;

/** The four walls round a room, seen from inside. */
export type Sides = Record<"back" | "front" | "left" | "right", T.Object3D>;

/** What a wall is covered with: plaster, and below `dado` metres something that can take a knock. */
const ROOMS = {
  lounge: { plaster: "wall #efdab0", dado: 1.04, lower: "panels", trim: OAK },
  plum: { plaster: "wall #774656", dado: 1.04, lower: "panels", trim: OAK },
  hall: { plaster: "wall #d3ad72", dado: 1.1, lower: "tiles", trim: "gloss #26392f" },
  class: { plaster: "wall #efe3c6", dado: 1, lower: "boards", trim: "gloss #7d8f79" },
} as const;
type Cover = keyof typeof ROOMS | "brick";
export type Stretch = [from: number, to: number, cover: Cover];

/* ---------- mouldings ---------- */

type Profile = [out: number, up: number][];
const SKIRTING: Profile = [[0.024, 0], [0.024, 0.115], [0.016, 0.125], [0.018, 0.14], [0.008, 0.155], [0, 0.16]];
const RAIL: Profile = [[0, -0.04], [0.026, -0.036], [0.028, -0.012], [0.046, 0], [0.046, 0.016], [0.03, 0.026], [0, 0.028]];
const PICTURE_RAIL: Profile = [[0, -0.03], [0.012, -0.026], [0.014, 0], [0.028, 0.008], [0.026, 0.024], [0, 0.026]];
const CORNICE: Profile = [[0, -0.19], [0.022, -0.185], [0.024, -0.15], [0.034, -0.145], [0.04, -0.11], [0.062, -0.07], [0.1, -0.042], [0.104, -0.022], [0.12, -0.02], [0.12, 0]];
const COPING: Profile = [[0.03, -0.09], [0.075, -0.07], [0.075, -0.02], [0, 0.035]];
const round = (radius: number, from: number, till: number) => Array.from({ length: 7 }, (_, i): Profile[number] => {
  const a = from + ((till - from) * i) / 6;
  return [Math.cos(a) * radius, Math.sin(a) * radius];
});
const GUTTER: Profile = [...round(0.075, -Math.PI, 0), ...round(0.062, 0, -Math.PI)];

/** A strip with a profile, given from the bottom up, along x. */
function moulding(to: T.Object3D, x0: number, x1: number, y: number, profile: Profile, paint: string, z = 0) {
  const spots = profile.slice(1).flatMap(([out, up], i) => {
    const [o, u] = profile[i];
    const at = (x: number, a: number, b: number) => [x, y + b, z + a];
    return [at(x0, o, u), at(x1, o, u), at(x1, out, up), at(x0, o, u), at(x1, out, up), at(x0, out, up)].flat();
  });
  add(to, new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(spots, 3)), paint, [0, 0, 0]);
}

/** A board whose front is smaller than its back by `slope` on all sides, like the middle of a panel. */
function raised(to: T.Object3D, [w, h, d]: Vec3, slope: number, paint: string, at: Vec3) {
  const geometry = new T.BoxGeometry(w, h, d).toNonIndexed();
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++)
    if (position.getZ(i) > 0) position.setXY(i, position.getX(i) * (1 - (2 * slope) / w), position.getY(i) * (1 - (2 * slope) / h));
  geometry.computeVertexNormals();
  add(to, geometry, paint, at);
}

/* ---------- walls ---------- */

/** A strip of wall between two heights as rectangles round the holes. */
function around([from, to]: [number, number], low: number, high: number, holes: Hole[]) {
  const edges = [from, to, ...holes.flatMap((h) => [h.x - h.width / 2, h.x + h.width / 2]).filter((x) => x > from && x < to)].sort((a, b) => a - b);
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

const framed = (holes: Hole[]) => holes.map((h) => ({ ...h, width: h.width + 0.2 }));

type Slab = [low: number, high: number, back: number, front: number, paint: string];
/** A strip of wall as thick as from `back` to `front`. */
function strip(to: T.Object3D, span: [number, number], holes: Hole[], [low, high, back, front, paint]: Slab) {
  for (const [x0, x1, y0, y1] of around(span, low, high, holes))
    block(to, [x1 - x0, y1 - y0, front - back], paint, [(x0 + x1) / 2, (y0 + y1) / 2, (back + front) / 2]);
}
/** A moulding along a wall, up to the boards round the holes. */
const mould = (to: T.Object3D, span: [number, number], holes: Hole[], y: number, profile: Profile, paint: string) => {
  for (const [x0, x1] of around(span, y - 0.001, y + 0.001, framed(holes))) moulding(to, x0, x1, y, profile, paint);
};

/** One side of a wall in a room. */
function roomSide(to: T.Object3D, span: [number, number], holes: Hole[], thick: number, cover: keyof typeof ROOMS) {
  const { plaster, dado, lower, trim } = ROOMS[cover];
  const front = cover === "hall" ? 0.036 : 0;
  strip(to, span, holes, [0, TALL, -thick / 2, front && Math.abs(span[1] - span[0]) < 4 ? front : 0, plaster]);
  mould(to, span, holes, 0, SKIRTING.map(([out, up]) => [out + front, up]), lower === "boards" ? CREAM : trim);
  mould(to, span, holes, dado, RAIL.map(([out, up]) => [out + front, up]), trim);
  mould(to, span, holes, 3.02, PICTURE_RAIL.map(([out, up]) => [out + front, up]), cover === "hall" ? CREAM : trim);
  mould(to, span, holes, CEILING, CORNICE, "paint #ece4d2");
  if (lower === "tiles") {
    strip(to, span, holes, [0, dado, 0, front + 0.01, "ceramic #41604f"]);
    strip(to, span, holes, [dado - 0.2, dado - 0.1, 0, front + 0.013, "ceramic #c39a55"]);
    return;
  }
  for (const [x0, x1, y0, y1] of around(span, 0.15, dado - 0.03, holes)) {
    const [w, h, x, y] = [x1 - x0, y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2];
    if (lower === "boards") {
      block(to, [w, h, 0.004], "paint #4f5b4c", [x, y, 0.002]);
      const count = Math.max(1, Math.round(w / 0.118));
      for (let i = 0; i < count; i++) raised(to, [w / count - 0.002, h, 0.013], 0.004, trim, [x0 + ((i + 0.5) * w) / count, y, 0.0075]);
      continue;
    }
    block(to, [w, h, 0.006], "wood #4d3224", [x, y, 0.003]);
    const count = Math.max(1, Math.round(w / 0.68));
    const [bottom, top] = [0.05, 0.07];
    if (h < 0.3) continue;
    for (const [at, high] of [[y0 + bottom / 2, bottom], [y1 - top / 2, top]]) block(to, [w, high, 0.02], trim, [x, at, 0.01]);
    for (let i = 0; i <= count; i++) block(to, [i % count ? 0.09 : 0.06, h, 0.0202], trim, [x0 + (i * (w - 0.06)) / count + 0.03, y, 0.0101]);
    const wide = (w - 0.06) / count - 0.09;
    for (let i = 0; i < count; i++) raised(to, [wide - 0.03, h - bottom - top - 0.03, 0.014], 0.045, OAK, [x0 + 0.03 + ((i + 0.5) * (w - 0.06)) / count, y + (bottom - top) / 2, 0.013]);
  }
}

/** The street side of a wall. */
function facade(to: T.Object3D, span: [number, number], holes: Hole[], thick: number) {
  strip(to, span, holes, [0, TALL, -thick / 2, 0, BRICK]);
  strip(to, span, framed(holes), [0, 0.4, 0, 0.045, "brick #7a6257"]);
  mould(to, span, holes, 0.4, COPING, STONE);
  // Courses of darker brick, and bricks that carry the edge of the roof
  for (const [low, high] of [[1.22, 1.3], [2.44, 2.52]]) strip(to, span, holes, [low, high, 0, 0.004, "brick #5f4a45"]);
  strip(to, span, holes, [TALL - 0.08, TALL + 0.1, -thick / 2, 0.075, BRICK]);
  for (let x = span[0] + 0.12; x < span[1]; x += 0.23) block(to, [0.11, 0.075, 0.06], BRICK, [x, TALL - 0.117, 0.03]);
  // Stones at the corners, long and short by turns
  for (const [end, way] of [[span[0], 1], [span[1], -1]])
    for (let i = 0; i < 10; i++) {
      const long = i % 2 ? 0.26 : 0.4;
      raised(to, [long + 0.02, 0.312, 0.03], 0.012, STONE, [end + way * (long / 2 - 0.01), 0.6 + i * 0.318, 0.012]);
    }
  for (const { x, width, low, high, kind } of holes) {
    if (!low && high < 3) continue; // the porch covers the front door
    const wide = width + 0.1;
    if (kind === "window") {
      box(to, [width + 0.34, 0.075, 0.24], STONE, [x, low - 0.035, 0.03], 0.012);
      block(to, [width + 0.2, 0.04, 0.02], "stone #8f8472", [x, low - 0.09, 0.012]);
    }
    // A flat arch of bricks on edge, with a keystone
    const count = Math.round(wide / 0.082) | 1;
    for (let i = 0; i <= count; i++) {
      const key = i === count; // the last one is the keystone, in front of the middle
      const [a, b] = key ? [-0.1 / wide, 0.1 / wide] : [i / count - 0.5, (i + 1) / count - 0.5];
      const [foot, top] = [high - 0.02, high + (key ? 0.33 : 0.27)];
      const shape = new T.Shape([[a * wide + 0.004, foot], [b * wide - 0.004, foot], [b * (wide + 0.2) - 0.004, top], [a * (wide + 0.2) + 0.004, top]].map(([u, v]) => new T.Vector2(u, v)));
      add(to, new T.ExtrudeGeometry(shape, { depth: key ? 0.045 : 0.018, bevelEnabled: false }), key ? STONE : `leather hsl(${14 + ((i * 7) % 6)}, ${36 + ((i * 3) % 4) * 3}%, ${43 + ((i * 5) % 7) * 2}%)`, [x, 0, 0]);
    }
  }
}

/* ---------- windows and doors ---------- */

const FRAME = -0.115; // the middle of a window frame, from the inner side of an outer wall

/** Sash windows side by side in one hole: the lower half slides up behind the upper one. `cast` gets what makes a shadow, `panes` the glass. */
function sashes(to: T.Object3D, cast: T.Object3D, { x, width, low, high }: Hole, panes: T.BufferGeometry[], random: () => number) {
  const tall = high - low;
  const bays = Math.round(width / 1.02);
  const bay = (width - 0.05) / bays;
  for (let i = 0; i <= bays; i++) {
    const at = x + (i / bays - 0.5) * (width - 0.05);
    box(to, [i % bays ? 0.085 : 0.06, tall, 0.13], CREAM, [at, (low + high) / 2, FRAME], 0.006);
    block(cast, [0.08, tall, 0.06], dark, [at, (low + high) / 2, FRAME]);
  }
  box(to, [width, 0.06, 0.14], CREAM, [x, high - 0.03, FRAME], 0.006);
  box(to, [width, 0.05, 0.17], CREAM, [x, low + 0.02, FRAME - 0.02], 0.006);
  for (const y of [low + 0.05, (low + high) / 2, high - 0.04]) block(cast, [width, 0.07, 0.06], dark, [x, y, FRAME]);
  const h = (tall - 0.09) / 2 + 0.02;
  const w = bay - 0.075;
  for (let i = 0; i < bays; i++) {
    const at = x + ((i + 0.5) / bays - 0.5) * (width - 0.05);
    block(cast, [0.024, tall, 0.03], dark, [at, (low + high) / 2, FRAME]);
    for (const upper of [false, true]) {
      const lift = !upper && random() > 0.82 ? 0.1 + random() * 0.14 : 0; // somebody wanted some air
      const [y, z] = [upper ? high - 0.05 - h / 2 : low + 0.045 + h / 2 + lift, FRAME + (upper ? -0.03 : 0.012)];
      const [foot, head] = upper ? [0.035, 0.05] : [0.075, 0.035];
      for (const s of [-1, 1]) block(to, [0.042, h, 0.036], CREAM, [at + s * (w / 2 - 0.021), y, z]);
      block(to, [w, foot, 0.036], CREAM, [at, y - h / 2 + foot / 2, z]);
      block(to, [w, head, 0.036], CREAM, [at, y + h / 2 - head / 2, z]);
      block(to, [0.018, h - 0.05, 0.026], CREAM, [at, y, z]);
      block(to, [w - 0.06, 0.018, 0.026], CREAM, [at, y, z]);
      // Old glass is never quite flat: every pane throws back another bit of sky
      for (const u of [-1, 1]) for (const v of [-1, 1])
        panes.push(new T.PlaneGeometry(w / 2 - 0.04, h / 2 - 0.03).rotateX((random() - 0.5) * 0.035).rotateY(Math.PI + (random() - 0.5) * 0.035).translate(at + (u * w) / 4, y + (v * h) / 4, z));
      if (upper) continue;
      for (const s of [-1, 1]) block(to, [0.05, 0.018, 0.022], BRASS, [at + s * w * 0.27, y - h / 2 + 0.055, z + 0.026]);
      block(to, [0.055, 0.016, 0.03], BRASS, [at, y + h / 2 + 0.008, z]);
    }
  }
}

/** The boards round a hole, on one side of a wall: `x` is where that side has it. */
function architrave(face: T.Object3D, x: number, { width, low, high }: Hole, paint: string, z = 0) {
  const foot = low && low - 0.02;
  for (const [wide, thick, away] of [[0.115, 0.03 + z, 0.05], [0.035, 0.05 + z, 0.1]]) {
    for (const s of [-1, 1]) box(face, [wide, high - foot + away + wide / 2, thick], paint, [x + s * (width / 2 + away - 0.012), (foot + high + away + wide / 2) / 2, thick / 2], 0.004);
    box(face, [width + away * 2 + wide - 0.024, wide, thick], paint, [x, high + away - 0.012, thick / 2], 0.004);
  }
  if (low) return;
  for (const s of [-1, 1]) box(face, [0.15, 0.2, 0.056 + z], paint, [x + s * (width / 2 + 0.05), 0.1, 0.028 + z / 2], 0.004);
}

export type Wall = ReturnType<typeof buildWall>;

/**
 * A wall with holes in it. Hang things on `inner` and `outer`, the two faces: x runs along the wall, y up and z away
 * from it. Call `finish` when it is full. `shade` gets its shape once more, as a thinner shadow caster.
 */
export function buildWall(
  to: T.Object3D,
  shade: T.Object3D,
  o: { x: number; z: number; turn: number; span: [number, number]; thick: number; holes: Hole[]; covers: Stretch[]; back: Cover },
) {
  const whole = group(to, [o.x, 0, o.z], o.turn);
  const inner = group(whole, [0, 0, 0]);
  const outer = group(whole, [0, 0, -o.thick], Math.PI);
  const swap = o.holes.map((h) => ({ ...h, x: -h.x }));
  const corner = o.back !== "brick" || Math.abs(Math.sin(o.turn)) > 0.5 ? 0 : OUTER; // the long walls close the corners
  const behind: [number, number] = [-o.span[1] - corner, -o.span[0] + corner];
  for (const [from, till, cover] of o.covers) if (cover !== "brick") roomSide(inner, [from, till], o.holes, o.thick, cover);
  if (o.back === "brick") facade(outer, behind, swap, o.thick);
  else roomSide(outer, behind, swap, o.thick, o.back);

  const cast = group(shade, [o.x, 0, o.z], o.turn); // a little thinner, or the wall would lie half in its own shadow
  strip(cast, [o.span[0] - corner, o.span[1] + corner], o.holes, [0, TALL, 0.04 - o.thick, -0.04, dark]);

  const random = seeded(Math.round(Math.abs(o.x * 31 + o.z * 17)) + 5);
  const panes: T.BufferGeometry[] = [];
  const leaves: { hinge: T.Object3D; open: number; wide: number }[] = [];
  const headers: T.Box3[] = [];
  whole.updateWorldMatrix(true, false);
  for (const hole of o.holes) {
    const { x, width, low, high } = hole;
    const middle = -o.thick / 2;
    const cover = o.covers.find(([from, till]) => x > from && x < till)![2];
    const paint = cover === "class" ? "gloss #dfd8c3" : CREAM;
    architrave(inner, x, hole, paint, cover === "hall" ? 0.036 : 0);
    if (hole.kind === "window") {
      sashes(inner, cast, hole, panes, random);
      // The niche: its lining, and a board to put things on
      for (const s of [-1, 1]) block(inner, [0.02, high - low, 0.1], paint, [x + s * (width / 2 - 0.008), (low + high) / 2, -0.045]);
      block(inner, [width, 0.02, 0.1], paint, [x, high - 0.008, -0.045]);
      box(inner, [width + 0.36, 0.034, 0.16], paint, [x, low - 0.005, 0.015], 0.012);
      block(inner, [width + 0.24, 0.07, 0.022], paint, [x, low - 0.055, 0.011]);
      continue;
    }
    const clear = hole.kind === "door" ? LEAF : high - 0.09;
    headers.push(new T.Box3(
      new T.Vector3(x - width / 2, clear, -o.thick),
      new T.Vector3(x + width / 2, TALL, 0),
    ).applyMatrix4(whole.matrixWorld));
    for (const s of [-1, 1]) box(inner, [0.09, high, o.thick + 0.02], paint, [x + s * (width / 2 - 0.045), high / 2, middle], 0.004);
    box(inner, [width, 0.09, o.thick + 0.02], paint, [x, high - 0.045, middle], 0.004);
    architrave(outer, -x, hole, CREAM, o.back === "hall" ? 0.036 : 0);
    if (hole.kind === "arch") {
      // Brackets in the corners, and a dark board where the floors meet
      for (const s of [-1, 1]) {
        const curve = new T.Shape([new T.Vector2(0, 0), new T.Vector2(0.4, 0), ...Array.from({ length: 9 }, (_, i) => new T.Vector2(0.4 - 0.36 * Math.sin((i * Math.PI) / 16), -0.4 + 0.36 * Math.cos((i * Math.PI) / 16))), new T.Vector2(0, -0.4)].map((v) => new T.Vector2(v.x * -s, v.y)));
        add(inner, new T.ExtrudeGeometry(curve, { depth: 0.07, bevelEnabled: false }), paint, [x + s * (width / 2 - 0.09), high - 0.09, middle - 0.035]);
      }
    } else {
      if (high > LEAF + 0.3) {
        // Three small windows over the door
        const wide = width - 0.18;
        box(inner, [wide, 0.12, 0.12], paint, [x, LEAF + 0.03, middle], 0.006);
        for (let i = 0; i < 4; i++) block(inner, [i % 3 ? 0.03 : 0.05, high - LEAF - 0.12, 0.05], paint, [x + (i / 3 - 0.5) * (wide - 0.05), (high + LEAF) / 2, middle]);
        for (const y of [LEAF + 0.1, high - 0.11]) block(inner, [wide, 0.05, 0.05], paint, [x, y, middle]);
        for (let i = 0; i < 3 && o.back === "brick"; i++)
          panes.push(new T.PlaneGeometry(wide / 3, high - LEAF - 0.12).rotateY(Math.PI + (random() - 0.5) * 0.03).translate(x + ((i - 1) * wide) / 3, (high + LEAF) / 2, middle));
      }
      if (o.back === "brick") {
        // Shut doors as the sun sees them. The real ones cast nothing: they would do it only while their wall shows
        block(cast, [width - 0.18, 0.96, 0.03], dark, [x, 0.48, middle]);
        for (const at of [-1, -0.03, 0.03, 1]) block(cast, [0.08, high, 0.03], dark, [x + (at * (width - 0.26)) / 2, high / 2, middle]);
        for (const y of [1.4, 1.8, LEAF]) block(cast, [width, 0.05, 0.03], dark, [x, y, middle]);
      }
      for (const s of [-1, 1]) leaves.push({ hinge: group(whole, [x + s * (width / 2 - 0.095), 0, middle], s > 0 ? Math.PI : 0), open: s, wide: width / 2 - 0.1 });
    }
    box(inner, [width - 0.16, 0.012, o.thick + 0.03], "wood #7d583d", [x, 0.004, middle], 0.004);
  }
  return {
    whole, inner, outer, leaves, headers, holes: o.holes,
    finish(paints: Paints) {
      if (panes.length) add(whole, mergeGeometries(panes), paints.glass, [0, 0, 0]).castShadow = false;
      merge(inner, paints.inside).castShadow = false; // `shade` does it for the wall, and what stands against it hardly shows one
      merge(outer, o.back === "brick" ? paints.outside : paints.inside).castShadow = o.back !== "brick";
    },
  };
}

/* ---------- floors and ceilings ---------- */

/** Changes the colour and the shine of the first `count` corners of a merged mesh by where they are. */
function weather(mesh: T.Mesh, count: number, at: (spot: T.Vector3, color: T.Color, i: number) => number | void) {
  const { position, color, finish } = mesh.geometry.attributes;
  const [spot, tone] = [new T.Vector3(), new T.Color()];
  for (let i = 0; i < count; i++) {
    const rough = at(spot.fromBufferAttribute(position, i), tone.fromBufferAttribute(color, i), i);
    color.setXYZ(i, tone.r, tone.g, tone.b);
    if (rough) finish.setX(i, Math.min(1, finish.getX(i) * rough));
  }
}

/** Where people walk most: from the doors to the seats, along these lines. */
const PATHS = [
  [3.1, -5.5, 2.6, -1.6], [2.6, -1.6, -0.4, 0.2], [2.6, -1.6, 4.6, 1.1], [4.6, 1.1, 7.5, 2.9], [-0.4, 0.2, 4.6, 1.1], [-0.4, 0.2, -5.6, 0.6], [4.6, 1.1, 5.4, -2.2],
  [10.5, 2.9, 14.4, 2.6], [14.4, 2.6, 20, 2.6], [12.3, 2.7, 12.4, -3], [12.4, -3, 19.6, -3.1], [14.8, 2.4, 14.8, -3], [17.2, 2.4, 17.2, -3],
];
const worn = (x: number, z: number) =>
  Math.max(...PATHS.map(([ax, az, bx, bz]) => {
    const [dx, dz] = [bx - ax, bz - az];
    const t = T.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    return Math.exp(-(((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2) / 0.32));
  }));

/** Old oak boards in the lounge and a herringbone floor in the class, paler and duller where people walk. The hall has tiles (class-furniture.ts). */
export function buildFloors(to: T.Object3D, paints: Paints) {
  const { x0, x1, z0, z1 } = HOUSE;
  const floor = group(to, [0, 0, 0]);
  const random = seeded(41);
  const flat = (w: number, d: number, pieces = 1, rows = 1) => new T.PlaneGeometry(w, d, pieces, rows).rotateX(-Math.PI / 2);
  const gaps: number[] = []; // how dark each corner is; the first ones are those of the boards

  const rows = Math.round((z1 - z0) / 0.118);
  const row = (z1 - z0) / rows;
  const GAP = 0.012; // a gap fades into its board, or it breaks up into dots further away
  for (let i = 0; i < rows; i++)
    for (let x = x0 - random() * 1.4; x < HALL.x0; ) {
      const long = 1.3 + random() * 1.3;
      const [a, b] = [Math.max(x0, x), Math.min(HALL.x0, x + long)];
      x += long;
      if (b - a < 0.02) continue;
      const pieces = Math.max(1, Math.round((b - a) / 0.8));
      const board = flat(b - a, row, pieces, 2);
      const { position } = board.attributes;
      for (let k = 0; k <= pieces; k++) position.setZ(pieces + 1 + k, GAP - row / 2);
      add(floor, board, `floor hsl(${26 + random() * 6}, ${36 + random() * 10}%, ${29 + random() * 9}%)`, [(a + b) / 2, 0, z0 + (i + 0.5) * row]);
      for (let k = 0; k < pieces * 2; k++) gaps.push(...(k < pieces ? [0.42, 1, 0.42, 1, 1, 0.42] : [1, 1, 1, 1, 1, 1]));
    }

  // Blocks of 48 by 12 cm, turned by 45 degrees; along the walls run three boards, which hide where the pattern stops
  const [wide, border] = [0.12, 0.435];
  const middle = { x: (HALL.x1 + x1) / 2, z: (z0 + z1) / 2 };
  const half = { x: (x1 - HALL.x1) / 2, z: (z1 - z0) / 2 };
  for (let i = -70; i < 70; i++)
    for (let k = -70; k < 70; k++) {
      const step = (((i - k) % 8) + 8) % 8;
      if (step && step !== 7) continue;
      const [a, b] = step ? [i + 0.5, k + 2] : [i + 2, k + 0.5];
      const [x, z] = [(a - b) * wide * Math.SQRT1_2, (a + b) * wide * Math.SQRT1_2];
      if (Math.abs(x) > half.x - 0.22 || Math.abs(z) > half.z - 0.22) continue;
      // The two ways the blocks lie catch the light differently
      add(floor, flat(wide * 4, wide), `floor hsl(${29 + random() * 6}, ${30 + random() * 8}%, ${(step ? 37 : 42) + random() * 8}%)`, [middle.x + x, 0, middle.z + z]).rotation.y = ((step ? 1 : -1) * Math.PI) / 4;
      gaps.push(1, 1, 1, 1, 1, 1);
    }
  for (const [i, tone] of ["#6f5137", "#4a3021", "#75563b"].entries()) {
    const [size, off] = [border / 3, (i + 0.5) * (border / 3)];
    for (const s of [-1, 1])
      for (const [w, d, x, z] of [[half.x * 2 - i * size * 2, size, 0, s * (half.z - off)], [size, (half.z - (i + 1) * size) * 2, s * (half.x - off), 0]]) {
        const pieces = 14; // for the worn places
        add(floor, w > d ? flat(w, d, pieces) : flat(w, d, 1, pieces), `floor ${tone}`, [middle.x + x, 0.002, middle.z + z]);
        for (let k = 0; k < pieces; k++) gaps.push(1, 1, 1, 1, 1, 1);
      }
  }

  for (const [from, till] of [[x0, HALL.x0], [HALL.x1, x1]]) block(floor, [till - from, 0.14, z1 - z0], "wood #4f3726", [(from + till) / 2, -0.074, 0]);
  for (const x of [HALL.x0 + INNER / 2, HALL.x1 - INNER / 2]) block(floor, [INNER + 0.02, 0.1, z1 - z0], "wood #7d583d", [x, -0.051, 0]); // under the walls
  block(floor, [x1 - x0 + OUTER * 2 + 0.1, 0.1, z1 - z0 + OUTER * 2 + 0.1], "stone #a39a88", [(x0 + x1) / 2, -0.09, 0]);
  const mesh = merge(floor, paints.inside);
  mesh.castShadow = false;
  const [oak, honey] = [new T.Color("#a27c55"), new T.Color("#b59d7b")];
  weather(mesh, gaps.length, ({ x, z }, color, i) => {
    const k = worn(x, z);
    color.lerp(x < HALL.x0 ? oak : honey, k * 0.4).multiplyScalar(gaps[i]);
    return 1.18 + k * 0.4;
  });
}

/** Where the lamps hang that light the rooms at night: over the kitchen, the tables, in the hall and in the class. */
export const LAMPS = { kitchen: [6.1, 2.95, -0.9], tables: [3.25, 2.95, 3.5], hall: [HALL.x, 3.5, 0.6], front: [13.3, 3.13, -2.9], back: [18.7, 3.13, 2.4] } satisfies Record<string, Vec3>;

/** Ceilings with their lamps. They are only there to be looked up at: building.ts hides them when the camera is above. */
export function buildCeilings(to: T.Object3D, paints: Paints) {
  const all = group(to, [0, 0, 0]);
  const glow = group(all, [0, 0, 0]);
  const { x0, x1, z0, z1 } = HOUSE;
  const deep = z1 - z0;
  const flat = (from: number, till: number, paint: string) => add(all, new T.PlaneGeometry(till - from, deep).rotateX(Math.PI / 2), paint, [(from + till) / 2, CEILING, 0]);

  // The lounge: painted boards on joists and beams
  flat(x0, HALL.x0, "planks #dccfb4");
  for (let i = 1; i < 18; i++) block(all, [HALL.x0 - x0, 0.09, 0.06], "wood #7a563c", [0, CEILING - 0.045, z0 + (i * deep) / 18]);
  for (const x of [-3.7, 0, 3.6]) {
    box(all, [0.24, 0.24, deep], "wood #55382a", [x, CEILING - 0.12, 0], 0.018);
    for (const s of x ? [1] : [-1, 1]) {
      box(all, [0.16, 0.5, 0.09], "wood #55382a", [x, CEILING - 0.48, s * (z1 - 0.045)], 0.015);
      box(all, [0.1, 0.1, 0.62], "wood #55382a", [x, CEILING - 0.42, s * (z1 - 0.27)], 0.012).rotation.x = s * 0.79;
    }
  }

  // The hall and the class: plaster, with beams that are boxed in
  flat(HALL.x0, HALL.x1, "wall #ece4d0"); // over the walls too
  flat(HALL.x1, x1, "wall #ece6d6");
  const white = "paint #ece4d2";
  for (const x of [CLASS_X - 1.85, CLASS_X + 1.85]) box(all, [0.24, 0.17, deep], white, [x, CEILING - 0.085, 0], 0.015);
  for (const [x, wide] of [[CLASS_X, 3.1], [CLASS_X - 3.68, 3.1], [CLASS_X + 3.68, 3.1]])
    for (const z of [-2.7, 2.7])
      for (const s of [-1, 1]) {
        box(all, [wide, 0.024, 0.05], white, [x, CEILING - 0.012, z + s * 2.3], 0.01);
        box(all, [0.05, 0.024, 4.6], white, [x + s * (wide / 2), CEILING - 0.012, z], 0.01);
      }
  // A way up to the attic
  for (const s of [-1, 1]) for (const [size, x, z] of [[[0.8, 0.03, 0.07], 0, s * 0.37], [[0.07, 0.03, 0.8], s * 0.37, 0]] as const) box(all, [...size], CREAM, [HALL.x + x, CEILING - 0.015, -3.9 + z], 0.006);
  box(all, [0.68, 0.012, 0.68], "gloss #ded2ba", [HALL.x, CEILING - 0.006, -3.9], 0.004);

  // They hang above the camera, so in the hall, where they are smaller, most of the rod is behind the ceiling
  const globe = Array.from({ length: 11 }, (_, i) => new T.Vector2(Math.sin(i * 0.262) * 0.175, 0.01 - Math.cos(i * 0.262) * 0.175));
  const { hall, front, back, tables, kitchen } = LAMPS;
  for (const [x, y, z] of [hall, [hall[0], hall[1], -2.4], [hall[0], hall[1], 3.8], front, [back[0], back[1], front[2]], [front[0], front[1], back[2]], back]) {
    const size = x === HALL.x ? 0.75 : 0.9;
    prop(all, "building/rose", [x, CEILING, z], 0, size * 0.85);
    prop(all, "building/school-lamp", [x, y + 0.83 * size, z], 0, size);
    add(glow, new T.LatheGeometry(globe, 26), "#ffffff", [x, y, z]).scale.setScalar(size);
  }
  for (const [x, y, z] of [tables, [tables[0] - 1.5, tables[1], tables[2]], [tables[0] + 1.5, tables[1], tables[2]], kitchen]) {
    prop(all, "building/shade", [x, y + 1, z]);
    ball(glow, 0.052, "#ffffff", [x, y + 0.06, z]);
  }
  const lights = merge(glow, paints.lamps);
  lights.castShadow = false;
  const edge = new T.Color("#d9c4a0");
  // Milk glass: darker at the edge, where it curves away
  const { normal } = lights.geometry.attributes;
  weather(lights, normal.count, (_, color, i) => void color.lerp(edge, Math.min(1, Math.abs(normal.getY(i)) ** 2 * 0.9)));
  const mesh = merge(all, paints.inside);
  mesh.castShadow = false;
  // Only what the floor throws back lights a ceiling, and that is less here than in a real room
  weather(mesh, mesh.geometry.attributes.position.count, (_, color) => void color.multiplyScalar(1.35));
  return all;
}

/* ---------- the roof ---------- */

const PITCH = 2.9; // how high the roof is
const OVER = 0.55; // how far it sticks out
const REACH = HOUSE.z1 + OUTER + OVER;
const EAVES = TALL + 0.2;
const roofAt = (z: number) => EAVES + PITCH * (1 - Math.abs(z) / REACH);

const DORMERS = [[-3.7, 1], [1.85, 1], [16, 1], [-2.6, -1], [4.6, -1], [13.4, -1], [18.4, -1]];
const CHIMNEYS = [-5.4, 13.9, 20.2];

/** The roof with its dormers and chimneys, the gable over the entrance with a clock, and the bell tower. `shade` gets its shape in a few boxes, for the shadow. */
export function buildRoof(to: T.Object3D, shade: T.Object3D, paints: Paints) {
  const roof = group(to, [0, 0, 0]);
  const glass = group(roof, [0, 0, 0]); // windows that light up at night
  const [x0, x1] = [HOUSE.x0 - OUTER - OVER, HOUSE.x1 + OUTER + OVER];
  const [x, w] = [(x0 + x1) / 2, x1 - x0];
  const lean = Math.atan2(PITCH, REACH);
  const long = Math.hypot(PITCH, REACH);

  roofShadow(shade, x, w);

  // Slates. These come first, because `weather` counts from the start
  const [across, down] = [60, 14];
  for (const s of [-1, 1]) {
    const side = new T.PlaneGeometry(w, long, across, down).rotateX(-Math.PI / 2).toNonIndexed();
    const { uv } = side.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, (1 - uv.getY(i)) * long); // the rows run down to the gutter
    side.userData.metres = true;
    add(group(roof, [x, EAVES + PITCH / 2, (s * REACH) / 2], s > 0 ? 0 : Math.PI), side, SLATE, [0, 0, 0]).rotation.x = lean;
  }
  const random = seeded(77);
  for (const s of [-1, 1]) {
    const side = group(roof, [x, EAVES + PITCH / 2, (s * REACH) / 2], s > 0 ? 0 : Math.PI);
    side.rotation.set(lean, side.rotation.y, 0, "YXZ");
    block(side, [w, 0.08, long], EAVE, [0, -0.05, 0]);
    // Slates that were replaced, or have slipped
    for (let i = 0; i < 70; i++)
      block(side, [0.24, 0.012, 0.3], `slate hsl(${200 + random() * 40}, ${4 + random() * 5}%, ${34 + random() * 26}%)`, [(random() - 0.5) * (w - 0.6), 0.008, (Math.round((random() - 0.5) * 20) / 20) * (long - 0.7)]).rotation.y = random() > 0.85 ? 0.12 : 0;
    // Ends of the slopes: a board with a moulded edge
    for (const e of [-1, 1]) {
      box(side, [0.05, 0.26, long + 0.05], EAVE, [e * (w / 2 + 0.01), -0.08, 0], 0.008);
      box(side, [0.03, 0.06, long + 0.05], EAVE, [e * (w / 2 + 0.045), 0.02, 0], 0.008);
    }
    // Under the edge: boards, brackets, and the gutter that hangs from it
    block(roof, [w, 0.03, OVER + 0.02], EAVE, [x, EAVES - 0.09, s * (REACH - OVER / 2)]);
    block(roof, [w, 0.16, 0.03], EAVE, [x, EAVES - 0.04, s * (REACH - 0.02)]);
    for (let i = 0; i < 38; i++) block(roof, [0.07, 0.1, OVER - 0.12], EAVE, [x0 + 0.65 + (i * (w - 1.3)) / 37, EAVES - 0.15, s * (REACH - OVER / 2 - 0.02)]);
    moulding(group(roof, [x, 0, s * (REACH + 0.075)], s > 0 ? 0 : Math.PI), -w / 2 - 0.04, w / 2 + 0.04, EAVES + 0.01, GUTTER, IRON);
    for (let i = 0; i < 26; i++) block(roof, [0.03, 0.1, 0.09], IRON, [x0 + 0.4 + (i * (w - 0.8)) / 25, EAVES - 0.045, s * (REACH + 0.03)]);
  }
  // Ridge tiles, each a little askew
  const count = Math.round(w / 0.46);
  for (let i = 0; i < count; i++) {
    const at = x0 + (i * w) / count;
    moulding(roof, at, at + w / count - 0.006, EAVES + PITCH - 0.03 + random() * 0.014, round(0.13, -0.3, Math.PI + 0.3).reverse(), `stone hsl(${14 + random() * 6}, 30%, ${37 + random() * 9}%)`);
  }

  // The ends: brick with a round window
  wedge(roof, [w - OVER * 2, PITCH - 0.25, REACH * 2 - 1.1], BRICK, [x, EAVES + (PITCH - 0.25) / 2 - 0.08, 0]);
  for (const s of [-1, 1]) {
    const end = group(roof, [x + s * (w / 2 - OVER), EAVES + 1.02, 0], (s * Math.PI) / 2);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const stone = box(end, [0.23, i % 4 ? 0.17 : 0.24, 0.07], i % 4 ? "leather #7d5140" : STONE, [Math.cos(a) * 0.64, Math.sin(a) * 0.64, 0.02], 0.006);
      stone.rotation.z = a + Math.PI / 2;
    }
    add(end, new T.TorusGeometry(0.52, 0.035, 6, 24), CREAM, [0, 0, 0.03]);
    rod(group(glass, [x + s * (w / 2 - OVER), EAVES + 1.02, 0], (s * Math.PI) / 2), 0.51, 0.03, "#ffffff", [0, 0, 0], 0.51, 12).rotation.x = Math.PI / 2;
    for (const a of [0, 1, 2, 3]) box(end, [0.026, 1.02, 0.04], CREAM, [0, 0, 0.03], 0.004).rotation.z = (a * Math.PI) / 4;
    for (const [y, half] of [[-0.62, 4.6], [1.12, 0.85]]) block(end, [half * 2, 0.08, 0.02], "brick #5f4a45", [0, y, 0.002]);
    ball(group(roof, [x + s * (w / 2 + 0.02), EAVES + PITCH + 0.1, 0]), 0.1, "stone #a65f45", [0, 0.1, 0], [1, 1.3, 1]);
    rod(roof, 0.09, 0.14, "stone #a65f45", [x + s * (w / 2 + 0.02), EAVES + PITCH + 0.08, 0], 0.05);
  }

  for (const [at, s] of DORMERS) {
    prop(roof, "building/dormer", [at, roofAt(4.5) - 0.15, s * 3.035], s > 0 ? 0 : Math.PI);
    add(group(glass, [at, roofAt(4.5) + 0.53, s * 4.505], s > 0 ? 0 : Math.PI), new T.PlaneGeometry(0.94, 0.82), "#ffffff", [0, 0, 0]);
  }
  for (const at of CHIMNEYS) prop(roof, "building/chimney", [at, EAVES + PITCH - 0.95, 0], at > 15 ? Math.PI : 0);
  prop(roof, "building/belfry", [HALL.x, TALL + 0.75, 2.6]);
  prop(roof, "building/gable", [HALL.x, TALL + 0.04, HOUSE.z1 + OUTER + 0.3 - 1.895]);

  // What never came down again
  const lost = (px: number, pz: number) => group(roof, [px, roofAt(pz), pz]);
  ball(lost(-0.6, -5.6), 0.11, "leather #b9583f", [0, 0.1, 0]);
  ball(lost(17.9, 5.9), 0.035, "fabric #c9cf6a", [0, 0.05, 0]);
  const plane = [[0, 0, -0.17], [0.11, 0.035, 0.12], [0.015, 0.02, 0.12], [0, -0.05, 0.12], [-0.015, 0.02, 0.12], [-0.11, 0.035, 0.12]];
  const folds = [0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 5, 4].flatMap((i) => plane[i]);
  add(roof, new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(folds, 3)), "paint #f4efe2", [4.9, EAVES + 0.09, REACH + 0.06]).rotation.set(0.5, 0.7, 0);
  rod(lost(6.1, -3.7), 0.13, 0.025, "gloss #3f8a8c", [0, 0.03, 0], 0.115).rotation.x = -lean;

  const clock = group(roof, [HALL.x, TALL + 0.14 + 0.72, HOUSE.z1 + OUTER + 0.3]);
  rod(clock, 0.46, 0.06, "gloss #f4ecd8", [0, 0, 0.01], 0.46).rotation.x = Math.PI / 2;
  add(clock, new T.TorusGeometry(0.45, 0.022, 6, 32), IRON, [0, 0, 0.04]);
  for (let i = 0; i < 12; i++) box(clock, [i % 3 ? 0.018 : 0.03, i % 3 ? 0.06 : 0.1, 0.01], "gloss #26221f", [Math.sin((i * Math.PI) / 6) * 0.36, Math.cos((i * Math.PI) / 6) * 0.36, 0.044], 0.002).rotation.z = (-i * Math.PI) / 6;
  const ink = matte("#26221f", { roughness: 0.4 });
  const [small, big] = [0.2, 0.32].map((far) => {
    const hand = group(clock, [0, 0, 0.055]);
    hand.userData.moves = true;
    box(hand, [0.03, far + 0.06, 0.012], ink, [0, far / 2 - 0.03, 0], 0.004).castShadow = false;
    return hand;
  });

  const panes = merge(glass, paints.panes);
  panes.castShadow = false;
  weather(panes, panes.geometry.attributes.position.count, ({ y }, color) => void color.multiplyScalar(0.55 + 0.45 * T.MathUtils.clamp((y - EAVES - 0.4) / 1.1, 0, 1)));
  // Moss where it stays damp, on the side to the yard and near the gutters, and streaks below the ridge
  const [moss, soot] = [new T.Color("#66713f"), new T.Color("#4a4a4c")];
  const mesh = merge(roof, paints.outside);
  mesh.castShadow = false;
  weather(mesh, across * down * 12, ({ x: px, y, z }, color) => {
    const low = (EAVES + PITCH - y) / PITCH;
    const patch = Math.sin(px * 0.9 + z) + Math.sin(px * 2.3 - z * 1.7) * 0.6 + Math.sin(px * 0.37 + 2);
    color.lerp(moss, T.MathUtils.clamp((low - 0.5) * 0.8 + patch * 0.3, 0, 0.8) * (z < 0 ? 1 : 0.4));
    color.lerp(soot, T.MathUtils.clamp(0.3 - low + patch * 0.08, 0, 0.35));
  });
  return {
    roof,
    /** Sets the clock over the entrance. */
    setClock(hour: number) {
      small.rotation.z = (-hour / 6) * Math.PI;
      big.rotation.z = -hour * 2 * Math.PI;
    },
  };
}

/** The roof as simple as its shadow is, everywhere a little inside the real one. */
function roofShadow(to: T.Object3D, x: number, w: number) {
  const tower = TALL + 0.75;
  wedge(to, [w - 0.1, PITCH, REACH * 2 - 0.1], dark, [x, EAVES + PITCH / 2 - 0.09, 0]);
  for (const [at, s] of DORMERS) {
    const base = roofAt(4.5);
    block(to, [1.18, 1, 2], dark, [at, base + 0.3, s * 3.45]);
    wedge(group(to, [at, base + 1.05, s * 3.1], Math.PI / 2), [3, 0.5, 1.4], dark, [0, 0, 0]);
  }
  for (const at of CHIMNEYS) for (const [size, y] of [[[0.94, 1.9, 0.56], 0.95], [[1.14, 0.16, 0.76], 2.03], [[0.8, 0.45, 0.2], 2.35]] as const) block(to, [...size], dark, [at, EAVES + PITCH - 0.95 + y, 0]);
  block(to, [1.96, 2.2, 1.96], dark, [HALL.x, tower + 1.1, 2.6]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) block(to, [0.17, 1.4, 0.17], dark, [HALL.x + a * 0.84, tower + 3, 2.6 + b * 0.84]);
  for (const [low, high, wide, narrow] of [[3.82, 4.1, 1.72, 1.28], [4.1, 5.62, 1.28, 0.04]]) rod(to, wide, high - low, dark, [HALL.x, tower + (low + high) / 2, 2.6], narrow, 4).rotation.y = Math.PI / 4;
  ball(to, 0.3, dark, [HALL.x, tower + 2.95, 2.6], [1, 1, 1], 1);
  wedge(group(to, [HALL.x, TALL + 1, 4.3], Math.PI / 2), [3.6, 1.9, 4.5], dark, [0, 0, 0]);
}

/* ---------- on the outside of the walls ---------- */

/** A board with a word on it. */
export function sign(to: T.Object3D, word: string, font: string, [w, h]: [number, number], at: Vec3, colors: [back: string, ink: string, edge: string]) {
  const s = group(to, at);
  const picture = drawn(Math.round((512 * w) / h / 4) * 2, 256, (g) => {
    g.fillStyle = colors[0];
    g.fillRect(0, 0, g.canvas.width, 256);
    g.font = `700 176px ${font}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const [ink, by] of [["rgba(0,0,0,0.45)", 5], [colors[1], 0]] as const) {
      g.fillStyle = ink;
      g.fillText(word, g.canvas.width / 2 + by, 138 + by);
    }
  });
  box(s, [w + 0.1, h + 0.1, 0.05], colors[2], [0, 0, 0], 0.02);
  add(s, new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: picture, roughness: 0.6 }), [0, 0, 0.026]).castShadow = false;
}

/** A lantern on a wall, and its light. */
function lantern(face: T.Object3D, lamps: T.Object3D, x: number, y: number, z = 0) {
  prop(face, "building/lantern", [x, y, z]).castShadow = false;
  rod(lamps, 0.035, 0.15, "#ffffff", [x, y - 0.09, z + 0.27], 0.045);
}

/** What makes the front door the front door: a porch with the name on it, lamps, a letter box and two trees. */
export function entrance(outer: T.Object3D, font: string, paints: Paints) {
  const e = group(outer, [HALL.x, 0, 0]);
  const lamps = group(e, [0, 0, 0]);
  prop(e, "building/porch", [0, 1.965, 0]);
  sign(e, t("Studyland"), font, [3.1, 0.56], [0, 3.41, 0.53], ["#4a2434", "#e9c987", BRASS]);
  for (const s of [-1, 1]) {
    lantern(e, lamps, s * 1.42, 2.15);
    // Potted trees on both sides of the entrance.
    const tree = [s * DOOR_TREES.x, DOOR_TREES.z - OUTER] as const;
    const pot = [[0, 0], [0.24, 0], [0.26, 0.03], [0.33, 0.34], [0.37, 0.35], [0.38, 0.42], [0.35, 0.43], [0.33, 0.38], [0, 0.38]].map(([r, y]) => new T.Vector2(r, y));
    add(e, new T.LatheGeometry(pot, 28), "stone #a8644a", [tree[0], 0, tree[1]]);
    rod(e, 0.33, 0.02, "soil #4a3326", [tree[0], 0.385, tree[1]]);
    clipped(e, [tree[0], 0.42, tree[1]], 0.46, 1.75);
  }
  merge(lamps, paints.lamps).castShadow = false;
  // A letter box, a bell and a plate on the wall, worn stone and a mat on the floor
  box(e, [0.24, 0.3, 0.12], "gloss #7d2f2b", [1.42, 1.32, 0.06], 0.02);
  box(e, [0.15, 0.022, 0.01], IRON, [1.42, 1.41, 0.122], 0.004);
  box(e, [0.13, 0.05, 0.006], "gloss #efe6d0", [1.42, 1.3, 0.122], 0);
  box(e, [0.34, 0.24, 0.015], BRASS, [-1.42, 1.5, 0.008], 0.005);
  for (const [y, w] of [[1.56, 0.24], [1.51, 0.18], [1.46, 0.21], [1.42, 0.12]]) box(e, [w, 0.012, 0.004], "metal #6d5426", [-1.42, y, 0.017], 0);
  rod(e, 0.028, 0.016, BRASS, [-1.42, 1.28, 0.008]).rotation.x = Math.PI / 2;
  box(e, [3.3, 0.03, 1.2], STONE, [0, 0, 0.62], 0.012);
  for (const s of [-1, 1]) box(e, [0.86, 0.2, 0.95], STONE, [s * 2.04, -0.02, 0.46], 0.015);
  box(e, [1.7, 0.03, 0.8], "carpet #4a3a30", [0, 0.012, 0.68], 0.01);
  block(e, [1.5, 0.002, 0.6], "carpet #7d6248", [0, 0.0282, 0.68]);
}

/** Drains, lamps and the things that grow on a school over the years. x is as in the world. */
export function outfit(walls: Record<"north" | "south" | "west" | "east" | "lounge" | "class", Wall>, paints: Paints) {
  const { north, south, west, east } = walls;
  for (const [wall, list] of [[south, [-7.45, 3.6, 14.33, 21.45]], [north, [7.45, 0.3, -10.7, -21.45]], [west, [5.4]], [east, [-5.4]]] as const)
    for (const x of list) prop(wall.outer, "building/drain", [x, 1.84, 0]);
  // Air bricks near the ground
  for (const [wall, list] of [[south, [-3.7, 0, 5.2, 17.7]], [north, [-20, -13, 5.8, -7.4]], [west, [0.6]], [east, [0]]] as const)
    for (const x of list) {
      box(wall.outer, [0.24, 0.16, 0.02], "stone #7d5a4a", [x, 0.24, 0.05], 0.004);
      for (let i = 0; i < 4; i++) block(wall.outer, [0.018, 0.1, 0.004], "paint #1d1a18", [x - 0.075 + i * 0.05, 0.24, 0.061]);
    }
  // Sockets, switches with a pipe for the wire, and grilles for the air
  const plate = "gloss #e9e0cc";
  for (const [wall, list] of [[north, [-6.9, 1.2, 4.35, 11.2, 20.7]], [south, [-20.6, -14.35, -11.2, -3.6, 0.2, 3.7]], [west, [0.4, 4.2]], [east, [0, 4.8]], [walls.lounge, [-4.6, 0.7]], [walls.class, [4.9, -1.2]]] as const)
    for (const x of list) {
      box(wall.inner, [0.15, 0.09, 0.03], plate, [x, 0.3, 0.02], 0.006);
      for (const s of [-1, 1]) block(wall.inner, [0.022, 0.03, 0.002], "paint #2a2623", [x + s * 0.034, 0.3, 0.0355]);
    }
  for (const [wall, x] of [[north, 4.32], [north, 10.3], [south, -7.75], [walls.class, -3.95], [walls.lounge, 4.45]] as const) {
    box(wall.inner, [0.09, 0.09, 0.03], BRASS, [x, 1.32, 0.045], 0.006);
    ball(wall.inner, 0.011, plate, [x, 1.325, 0.065]);
    rod(wall.inner, 0.009, 2.32, "gloss #d8ccb2", [x, 2.52, 0.045]);
  }
  for (const [wall, x] of [[north, 1.1], [north, 12.2], [south, -14.33], [west, 3.4], [walls.lounge, -2]] as const) {
    box(wall.inner, [0.34, 0.2, 0.016], plate, [x, 3.28, 0.008], 0.004);
    for (let i = 0; i < 5; i++) block(wall.inner, [0.28, 0.012, 0.004], "paint #6d6353", [x, 3.21 + i * 0.034, 0.017]);
  }
  const { outer } = north;
  const lamps = group(outer, [0, 0, 0]);
  for (const x of [-4.55, -10.45]) lantern(outer, lamps, x, 2.2);
  merge(lamps, paints.lamps).castShadow = false;
  const thing = (name: string, at: Vec3, turn = 0) => void (prop(outer, `building/${name}`, at, turn).castShadow = false);
  thing("aircon", [-0.95, 2.75, 0]);
  thing("power-box", [-11, 1.35, 0]);
  rod(outer, 0.018, 2.05, "dull #6d7270", [-11.1, 2.6, 0.03]);
  thing("camera", [5.6, 3.3, 0.2], 0.5);
  ivy(west.outer, [-1.4, 5.72], (x, y) => 1.25 - (5.7 - x) * 0.17 - y * 0.1 + Math.sin(x * 2.1 + y) * 0.22);
  ivy(south.outer, [HOUSE.x0 - OUTER, -6.75], (x, y) => 0.95 - (x + 7.7) * 1.1 - y * 0.12 + Math.sin(y * 2.7) * 0.2);
}

/** Ivy on a wall between two places along it, as dense as `grows` says, 0 to 1. */
function ivy(face: T.Object3D, [from, till]: [number, number], grows: (x: number, y: number) => number) {
  const random = seeded(63);
  const leaf = clipped(new T.Group(), [0, 0, 0], 1, 1).geometry.attributes.uv; // every card shows the same spray of leaves
  const [spots, normals, uvs, colors]: number[][] = [[], [], [], []];
  const tint = new T.Color();
  for (let i = 0; i < (till - from) * 170; i++) {
    const [x, y] = [from + random() * (till - from), random() ** 1.15 * (TALL - 0.2)];
    const thick = grows(x, y) + Math.sin(x * 5.3 + y * 2) * 0.12 + Math.sin(y * 6.1 - x * 3) * 0.12; // in tongues, not in dots
    if (thick < 0.45) continue;
    const size = 0.24 + Math.min(0.3, (thick - 0.45) * 0.8) + random() * 0.1;
    const a = (random() - 0.5) * 2.4;
    const [side, up] = [[Math.cos(a), Math.sin(a)], [Math.sin(a), -Math.cos(a)]];
    const [near, far] = [0.015 + random() * 0.05, 0.06 + random() * 0.12];
    tint.setHSL(0.22 + random() * 0.07, 0.3 + random() * 0.1, 0.2 + random() * 0.2);
    for (const [k, [s, t]] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]].entries()) {
      spots.push(x + ((side[0] * s) / 2 + up[0] * (t - 0.5)) * size, Math.max(0.03, y + ((side[1] * s) / 2 + up[1] * (t - 0.5)) * size), t ? far : near);
      normals.push(side[0] * s * 0.3, 0.35, 0.9);
      uvs.push(leaf.getX(k), leaf.getY(k));
      const deep = t ? 1.6 : 0.8;
      colors.push(tint.r * deep, tint.g * deep, tint.b * deep);
    }
  }
  const geometry = new T.BufferGeometry();
  for (const [name, list, size] of [["position", spots, 3], ["normal", normals, 3], ["uv", uvs, 2], ["color", colors, 3]] as const) geometry.setAttribute(name, new T.Float32BufferAttribute(list, size));
  add(face, geometry, leafPaints().outside, [0, 0, 0]).castShadow = false;
  for (const at of till > 0 ? [0.12, 0.3, 0.5] : [0.8]) {
    const x = till - (till - from) * at;
    const stem = new T.CatmullRomCurve3([[x, -0.05], [x + 0.08, 0.7], [x - 0.12, 1.5], [x - 0.35, 2.4], [x - 0.3, 3.1]].map(([u, v]) => new T.Vector3(u, v, 0.025)));
    add(face, new T.TubeGeometry(stem, 12, 0.018, 5), "bark #5d4a3c", [0, 0, 0]);
  }
}

/** What the pupils painted on the blank back wall of the classroom: the whale that carries their school. The bricks show through. */
export function mural(outer: T.Object3D, x: number) {
  const m = group(outer, [-x, 0.67, 0.008]);
  let layer = 0;
  const shape = (points: number[][], color: string, smooth = true) => {
    const line = points.map(([u, v]) => new T.Vector3(u, v, 0));
    const edge = smooth ? new T.CatmullRomCurve3(line, true, "centripetal").getPoints(points.length * 5) : line;
    add(m, new T.ShapeGeometry(new T.Shape(edge.map((v) => new T.Vector2(v.x, v.y)))), `brick ${color}`, [0, 0, 0.0022 * layer]).castShadow = false;
  };
  const spot = (u: number, v: number, r: number, color: string, sides = 12) => add(m, new T.CircleGeometry(r, sides), `brick ${color}`, [u, v, 0.0022 * layer]).castShadow = false;
  const random = seeded(12);

  // The sky from night to morning, in strokes that don't quite end at the same place
  const sky = ["#33435f", "#3f5f78", "#5f8790", "#a9ab8a", "#d9ab6e", "#cf7f58"];
  for (const [i, color] of sky.entries()) {
    const top = 2.78 - i * 0.44;
    const [l, r] = [-4.25 + random() * 0.18, 4.25 - random() * 0.18];
    const waves = Array.from({ length: 18 }, (_, k) => [l + ((r - l) * k) / 17, i ? top + Math.sin(k * 0.8 + i * 1.7) * 0.09 + (k / 17) * 0.12 : top + (random() - 0.5) * 0.04]);
    shape([...waves, [r, 0.12], [l, 0.12 + random() * 0.05]], color, false);
    layer++;
  }
  for (let i = 0; i < 9; i++) shape([[-4 + i * 0.93, 0.2], [-3.95 + i * 0.93, 0.2], [-3.955 + i * 0.93, -0.02 - random() * 0.2], [-3.99 + i * 0.93, -0.02 - random() * 0.2]], sky[5], false); // it ran
  spot(1.5, 1.5, 0.98, "#efd9a4", 36);
  layer++;
  spot(1.5, 1.5, 0.86, "#f3e6c4", 36);
  layer++;
  for (let i = 0; i < 34; i++) spot(-4 + random() * 8, 1.95 + random() * 0.75, 0.012 + random() * 0.022, "#f1e8d0", 5);
  layer++;

  // The whale, swimming to the left, with the village on its back
  const blue = "#2c4a5c";
  shape([[1.55, 1.12], [2.1, 1.32], [2.5, 1.62], [2.72, 2.0], [2.45, 2.02], [2.2, 2.2], [2.6, 2.28], [2.95, 2.08], [3.3, 2.32], [3.62, 2.18], [3.35, 1.95], [3.02, 1.9], [2.85, 1.5], [2.45, 1.02], [1.9, 0.72]], blue);
  shape([[-2.75, 1.0], [-2.65, 1.42], [-2.2, 1.72], [-1.4, 1.82], [-0.3, 1.74], [0.8, 1.5], [1.8, 1.24], [2.3, 1.18], [1.9, 0.8], [1.1, 0.52], [0, 0.38], [-1.2, 0.36], [-2.2, 0.5], [-2.65, 0.72]], blue);
  layer++;
  shape([[-2.72, 0.92], [-2.2, 0.92], [-1.4, 0.86], [-0.6, 0.72], [0.2, 0.6], [0.95, 0.52], [0, 0.4], [-1.2, 0.38], [-2.2, 0.52], [-2.62, 0.72]], "#c9c4ac");
  layer++;
  shape([[-0.9, 0.82], [-0.45, 0.8], [-0.2, 0.42], [0.12, 0.12], [-0.3, 0.16], [-0.75, 0.44]], "#3d6274");
  layer++;
  for (let i = 0; i < 6; i++) shape([[-2.45 + i * 0.3, 0.86 - i * 0.02], [-2.3 + i * 0.3, 0.86 - i * 0.03], [-1.95 + i * 0.32, 0.5], [-2.05 + i * 0.32, 0.49]], "#a7a48f", false);
  spot(-2.12, 1.14, 0.075, "#f3e6c4");
  for (let i = 0; i < 16; i++) spot(-1.6 + random() * 3, 1.1 + random() * 0.38, 0.02 + random() * 0.045, "#46707f", 9);
  layer++;
  spot(-2.13, 1.14, 0.045, "#1f2a33");
  const house = (u: number, v: number, w: number, h: number, wall: string, top: string) => {
    shape([[u - w / 2, v], [u + w / 2, v], [u + w / 2, v + h], [u - w / 2, v + h]], wall, false);
    shape([[u - w * 0.62, v + h], [u + w * 0.62, v + h], [u, v + h * 1.7]], top, false);
  };
  for (const [u, v, w, h, wall, top] of [[-1.9, 1.66, 0.3, 0.24, "#d9b27a", "#8f4a3a"], [-1.5, 1.74, 0.26, 0.34, "#c9c4ac", "#5d3a4a"], [-0.72, 1.72, 0.85, 0.27, "#b4654c", "#4a5a62"], [-0.05, 1.64, 0.28, 0.26, "#8aa08c", "#8f4a3a"], [0.36, 1.55, 0.24, 0.3, "#d9b27a", "#4a5a62"]] as const) house(u, v, w, h, wall, top);
  layer++;
  house(-0.72, 1.9, 0.17, 0.42, "#efe2c4", "#c9803f");
  for (const [u, v] of [[-2.2, 1.6], [-1.16, 1.74], [0.12, 1.62], [0.66, 1.46]]) {
    shape([[u - 0.02, v], [u + 0.02, v], [u + 0.02, v + 0.16], [u - 0.02, v + 0.16]], "#4a3328", false);
    shape([[u - 0.13, v + 0.18], [u, v + 0.1], [u + 0.13, v + 0.18], [u + 0.1, v + 0.34], [u, v + 0.42], [u - 0.1, v + 0.34]], "#5f7a4c");
  }
  for (const [u, v] of [[-1.98, 1.76], [-1.84, 1.76], [-1.5, 1.92], [-1.5, 1.8], [-0.98, 1.82], [-0.85, 1.82], [-0.58, 1.82], [-0.45, 1.82], [-0.05, 1.76], [0.36, 1.68]]) shape([[u - 0.03, v], [u + 0.03, v], [u + 0.03, v + 0.08], [u - 0.03, v + 0.08]], "#f0cd7c", false);
  // Paper planes round it, and waves in front
  for (const [u, v, s, a] of [[-3.35, 2.1, 0.36, 0.25], [-2.9, 1.62, 0.26, 0.1], [0.9, 2.35, 0.3, -0.2], [3.5, 1.45, 0.3, 0.4]]) {
    const turn = (p: number, q: number) => [u + (p * Math.cos(a) - q * Math.sin(a)) * s, v + (p * Math.sin(a) + q * Math.cos(a)) * s];
    shape([turn(-1, 0), turn(0.6, 0.5), turn(0.35, 0.05)], "#f3ecd8", false);
    shape([turn(-1, 0), turn(0.35, 0.05), turn(0.3, -0.35)], "#c9c4b4", false);
    for (let i = 0; i < 4; i++) spot(...(turn(0.9 + i * 0.35, 0.1 + i * i * 0.03) as [number, number]), 0.018, "#f3ecd8", 6);
  }
  layer++;
  for (const [i, color] of ["#4f7f86", "#2f5866"].entries()) {
    const crest = Array.from({ length: 34 }, (_, k) => [-4.1 + (k * 8.2) / 33, 0.42 - i * 0.14 + Math.sin(k * 1.35 + i * 2) * 0.06]);
    shape([...crest, [4.12, 0.1], [-4.14, 0.13]], color, false);
    layer++;
  }
  // Everybody's hand, under the picture and up its right side
  const palette = ["#c25f43", "#d9a441", "#3f8a8c", "#7a4a66", "#e8dcc4", "#6f8f58"];
  for (let i = 0; i < 27; i++) {
    const [u, v] = i < 21 ? [-4 + i * 0.4 + random() * 0.1, -0.2 + random() * 0.07] : [4.42 + random() * 0.1, 0.1 + (i - 20) * 0.38];
    const lean = (random() - 0.5) * 0.7;
    const color = palette[Math.floor(random() * 6)];
    spot(u, v, 0.05, color, 8);
    for (let f = 0; f < 5; f++) {
      const a = lean + (f - 2.2) * (f ? 0.32 : 0.5);
      const [far, thin] = [f ? 0.125 : 0.085, 0.013];
      const [sx, sy] = [Math.sin(a), Math.cos(a)];
      shape([[u + sx * 0.03 - sy * thin, v + sy * 0.03 + sx * thin], [u + sx * 0.03 + sy * thin, v + sy * 0.03 - sx * thin], [u + sx * far + sy * thin, v + sy * far - sx * thin], [u + sx * far - sy * thin, v + sy * far + sx * thin]], color, false);
    }
  }
}

/** The solid parts of the entrance, for walking. */
export const PILLARS = [-1, 1].map((s) => ({
  x0: HALL.x + s * 2 - 0.33, x1: HALL.x + s * 2 + 0.33, z0: HOUSE.z1 + OUTER, z1: HOUSE.z1 + OUTER + 0.6,
}));
