// What is in the lounge: a sofa corner, a reading chair, study tables, a games corner, a kitchen and Michael's corner.
// The furniture is modelled (art/props/lounge.json); what is printed or on a screen is on one sheet (art/lounge_art.py).
// What moves when you touch it is not in here but in pokes.ts.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { furnishKitchen } from "./kitchen";
import { add, ball, block, box, footprint, group, laptop, merge, mug, plant, rod, seeded, type Vec3 } from "./kit";
import { DEN, HALL, SEATS, SETTEE, TABLES, TEACHER } from "./plan";
import { prop } from "./props";
import type { Paints, Sides } from "./shell";
import type { Solid } from "./walk";
import { file } from "./file";

export const BRASS = "metal #b08a45";
export const IRON = "dull #2b302f";
export const OAK = "wood #a8794a";
export const WALNUT = "wood #5b3a28";
export const [CREAM, RUST, OCHRE, TEAL, GREEN] = ["#e9dfc8", "#a8503a", "#c08f3c", "#2f6a6c", "#3f5a48"];

/** Where each picture is on the sheet: x, y, width and height. Printed by art/lounge_art.py. */
const SHEET = [1536, 1536];
const ART = {
  "cork": [4, 4, 480, 300], "crumbs-side": [4, 312, 180, 430], "toast-side": [4, 750, 180, 430], "machine": [192, 312, 232, 428],
  "map": [4, 1188, 400, 270], "menu": [192, 748, 400, 240], "space": [432, 312, 240, 330], "bands": [412, 996, 240, 330],
  "film": [600, 650, 240, 330], "friends": [412, 1334, 300, 190], "fern": [492, 4, 200, 280], "rules": [660, 988, 200, 280],
  "fizz": [680, 292, 140, 270], "hills": [720, 1276, 260, 180], "school": [700, 4, 250, 168], "fields": [828, 180, 190, 240],
  "crumbs-sign": [680, 570, 240, 72], "toast-sign": [828, 428, 240, 72], "machine-sign": [828, 508, 240, 44], "sum": [192, 996, 210, 150],
  "year": [958, 4, 210, 140], "pennant": [1176, 4, 210, 84], "darts": [1026, 152, 200, 200], "crumbs-screen": [1234, 96, 200, 160],
  "toast-screen": [1234, 264, 200, 160], "tv-screen": [848, 650, 200, 160], "tea": [1076, 360, 150, 200], "game": [1234, 432, 190, 190],
  "crayon": [1056, 568, 150, 190], "notes": [848, 818, 190, 126], "print": [868, 952, 150, 150], "pizza": [868, 1110, 150, 150],
  "noa": [988, 1268, 116, 138], "swings": [1026, 952, 116, 138], "sums": [1432, 432, 100, 136], "essay": [1432, 576, 100, 136],
  "comic": [1026, 1098, 100, 136], "egg": [1056, 766, 130, 130], "shade": [4, 1466, 128, 64], "record-0": [700, 180, 96, 96],
  "record-1": [988, 1414, 96, 96], "record-2": [1092, 1414, 96, 96], "record-3": [1112, 1242, 96, 96], "record-4": [1134, 1098, 96, 96],
  "note": [928, 560, 96, 70],
} as const;
type Art = keyof typeof ART;

/** A name, a place, and how it is turned, sized and tinted. */
type Spot = [name: string, x: number, y: number, z: number, turn?: number, scale?: number | Vec3, tint?: string];
const put = (to: T.Object3D, spots: Spot[]) => spots.map(([name, x, y, z, ...how]) => prop(to, name, [x, y, z], ...how));
/** A cushion that lies on the floor. */
export const lying = (to: T.Object3D, [x, y, z]: Vec3, turn: number, tint: string, size: Vec3 = [1.1, 1.1, 1.3]) =>
  void (prop(group(to, [x, y, z], turn), "lounge/cushion", [0, 0.045 * size[2], 0.235 * size[1]], 0, size, tint).rotation.x = -Math.PI / 2);
let sheet: Sheet | undefined;
/** The sheet is there once, for pokes.ts too. */
export const openSheet = () => (sheet ??= makeSheet());

/** The sheet with everything printed. What it puts up is one mesh for each wall in the end (see `join`). */
function makeSheet() {
  const art = new T.TextureLoader().load(file(`/textures/lounge-art${matchMedia("(pointer: coarse)").matches ? "-small" : ""}.webp`));
  Object.assign(art, { flipY: false, colorSpace: T.SRGBColorSpace, anisotropy: 4 });
  const ink = new T.MeshStandardMaterial({ map: art, roughness: 0.8, side: T.DoubleSide });
  const lit = new T.MeshBasicMaterial({ map: art, toneMapped: false });
  /** Puts a picture on a shape whose uv run from 0 to 1, or on a sheet this wide. */
  function show(to: T.Object3D, name: Art, shape: T.BufferGeometry | number, at: Vec3, paint: T.Material = ink) {
    const [x, y, w, h] = ART[name];
    const geometry = typeof shape === "number" ? new T.PlaneGeometry(shape, (shape * h) / w) : shape;
    const { uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / SHEET[0], (y + (1 - uv.getY(i)) * h) / SHEET[1]);
    const mesh = add(to, geometry, paint, at);
    mesh.castShadow = false;
    return mesh;
  }
  /** Something printed that lies on a table. */
  const lay = (to: T.Object3D, name: Art, wide: number, [x, y, z]: Vec3, turn: number) => show(to, name, wide, [x, y, z]).rotation.set(-Math.PI / 2, 0, turn);
  function framed(to: T.Object3D, name: Art, wide: number, [x, y]: [number, number], wood: string, tilt = 0) {
    const [, , w, h] = ART[name];
    const f = group(to, [x, y, 0.016]);
    f.rotation.z = tilt;
    const [half, up] = [wide / 2, (wide * h) / w / 2];
    for (const s of [-1, 1]) {
      box(f, [wide + 0.06, 0.03, 0.03], wood, [0, s * (up + 0.015), 0], 0.007);
      box(f, [0.03, up * 2, 0.03], wood, [s * (half + 0.015), 0, 0], 0.007);
    }
    show(f, name, wide, [0, 0, 0.002]);
  }
  /** A poster that somebody taped to the wall. */
  function taped(to: T.Object3D, name: Art, wide: number, [x, y]: [number, number], tilt = 0) {
    const p = group(to, [x, y, 0.006]);
    p.rotation.z = tilt;
    const mesh = show(p, name, wide, [0, 0, 0]);
    const { x: w, y: h } = new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position as T.BufferAttribute).max;
    for (const s of [-1, 1]) block(p, [0.07, 0.025, 0.001], "paper #d8c79a", [s * (w - 0.01), h - 0.01, 0.002]).rotation.z = s * -0.7;
  }
  return { ink, lit, show, lay, framed, taped };
}
export type Sheet = ReturnType<typeof makeSheet>;

/** Plants that stand on the floor or, `up` metres high, on a stool. */
const PLANTS: [x: number, z: number, size: number, up: number][] = [
  [-6.95, 4.85, 1.5, 0], [-6.35, 5.05, 0.8, 0], [6.95, 4.95, 1.35, 0], [-0.4, 5.0, 1.2, 0], [0.3, 5.12, 0.62, 0.42], [-5.02, -4.95, 0.72, 0],
];
/** Which of SEATS.lounge are beanbags. */
export const BEANBAGS = [1, 4];
/** The first coat hook, on the wall to the hall. */
export const HOOK = { x: -5.08, y: 1.77 };

/** A dart that sticks where a picture is. */
export function dart(to: T.Object3D, color: string, at: Vec3) {
  const one = group(to, at);
  one.rotation.set(1.48, 0, at[0]);
  rod(one, 0.003, 0.05, BRASS, [0, 0.03, 0]);
  rod(one, 0.006, 0.045, "metal #8c8a86", [0, 0.07, 0]);
  for (const turn of [0, Math.PI / 2]) block(one, [0.032, 0.035, 0.001], `paper ${color}`, [0, 0.115, 0]).rotation.y = turn;
  return one;
}

/** Fills the lounge and returns the cat, which breathes. */
export function furnishLounge(room: T.Object3D, wall: Sides, solids: Solid[], paints: Paints, _font: string) {
  const { back, front, left, right } = wall;
  const things = group(room, [0, 0, 0]); // everything here becomes one mesh for each set of props
  const rugs = group(room, [0, 0, 0]);
  const solid = (...all: T.Object3D[]) => solids.push(...all.map(footprint));

  const sheet = openSheet();
  const { ink, lit, show, lay, framed, taped } = sheet;

  /* ---------- the sofa corner ---------- */
  kilim(rugs, [DEN.x + 0.1, DEN.z - 1.1], [3.9, 2.7], 45, ["#472a35", "#823f30", "#d8cbb0", "#a87d3e", "#2e4a4c"]);
  braided(rugs, [1.5, 0.5], 1.1);
  const sofa = group(things, [DEN.x, 0, DEN.z - 2.97]);
  put(sofa, [["lounge/sofa", 0, 0, 0], ["lounge/throw", 0.637, 0.1, 0.03]]);
  for (const [name, x, size, turn, lean, tint] of [["cushion", -0.72, 0.9, 0.5, -0.42, OCHRE], ["cushion-knit", -0.5, 0.8, 0.12, -0.5, CREAM]] as const)
    prop(sofa, `lounge/${name}`, [x, 0.42, name === "cushion" ? 0.02 : 0.07], turn, size, tint).rotation.set(lean, turn, 0, "YXZ");
  solid(sofa);

  for (const i of BEANBAGS) {
    const { x, z, turn } = SEATS.lounge[i];
    const [cx, cz] = [x - Math.sin(turn) * 0.15, z - Math.cos(turn) * 0.15];
    solids.push({ x0: cx - 0.45, x1: cx + 0.45, z0: cz - 0.45, z1: cz + 0.45 });
  }

  const table = group(things, [DEN.x, 0, DEN.z - 1]);
  const edge = [[0, 0], [0.47, 0], [0.5, 0.01], [0.51, 0.022], [0.5, 0.034], [0, 0.036]].map(([r, y]) => new T.Vector2(r, y));
  add(table, new T.LatheGeometry(edge, 40), OAK, [0, 0.36, 0]);
  for (let i = 0; i < 4; i++) {
    const leg = group(table, [0, 0, 0], 0.8 + (i * Math.PI) / 2);
    rod(leg, 0.013, 0.38, WALNUT, [0.36, 0.18, 0], 0.024).rotation.z = 0.16;
  }
  rod(table, 0.4, 0.03, WALNUT, [0, 0.346, 0]);
  const pizza = group(table, [-0.03, 0.397, 0.02], 0.3);
  box(pizza, [0.38, 0.028, 0.38], "card #c8a877", [-0.2, 0.014, 0], 0.003);
  lay(pizza, "pizza", 0.35, [-0.2, 0.0292, 0], 0);
  for (const [x, z, color] of [[0.16, 0.36, RUST], [0.3, -0.31, TEAL], [-0.1, -0.35, CREAM]] as const) mug(table, [x, 0.396, z], color);
  solid(table);

  // The lamp at the sofa is the one that lights this corner at night (building.ts)
  const lamp = group(things, [DEN.x - 1.42, 0, DEN.z - 3.05]);
  rod(lamp, 0.14, 0.025, BRASS, [0, 0.0125, 0], 0.125);
  rod(lamp, 0.011, 1.6, BRASS, [0, 0.82, 0]);
  solids.push({ x0: lamp.position.x - 0.12, x1: lamp.position.x + 0.12, z0: lamp.position.z - 0.12, z1: lamp.position.z + 0.12 });

  // The settee closes the circle round the table; somebody left a jumper over its back
  const settee = group(things, [SETTEE.x, 0, SETTEE.z], SETTEE.turn, SETTEE.size);
  put(settee, [["lounge/settee", 0, 0, 0], ["lounge/jumper", 0.122, 0.091, -0.302, 0, 1, "#8a4a50"]]);
  solid(settee);

  /* ---------- on the round rug: a game that nobody finished ---------- */
  const crate = group(things, [1.5, 0, 0.5], 0.3);
  solid(...put(crate, [["lounge/low-table", 0, 0, 0]]));
  lay(crate, "game", 0.42, [-0.06, 0.3315, 0], 0.08);
  for (const [i, turn] of [0.1, 0.24, -0.05, 0.16].entries()) block(crate, [0.062, 0.002, 0.09], `paper ${i % 2 ? CREAM : RUST}`, [0.235, 0.332 + i * 0.002, -0.12]).rotation.y = turn;
  mug(crate, [0.24, 0.33, 0.24], GREEN);
  lying(things, [2.02, 0.012, -0.04], 2.3, "#c2a55e");
  const bag = group(things, [0.86, 0.012, 0.02], 0.9);
  prop(bag, "lounge/backpack", [0, 0.14, -0.2], 0, 0.95, "#4b5f58").rotation.x = Math.PI / 2; // on its back
  put(bag, [["lounge/notebook-open", 0.03, 0.01, 0.44, 0.4, 0.85]]);
  solid(bag);

  // A chair to read in, between the shelves and the window
  const [chair, pile] = put(things, [["lounge/armchair", -6.55, 0, -3.72, 1.15], ["lounge/book-pile", -6.62, 0, -3.12, 0.5]]);
  mug(things, [-6.6, 0.139, -3.12], OCHRE);
  solid(chair, pile);
  const shelves = put(back, [["lounge/bookshelf", -6.93, 0, 0.19], ["lounge/bookshelf", -5.86, 0, 0.19]]);
  solid(...shelves);
  // How high its boards are, how large books on each may be, and what stands there
  const boards = [[0.11, 0.84, "b.c"], [0.39, 0.84, "cb."], [0.67, 0.84, "bcp"], [0.96, 0.92, "p.b"], [1.28, 1.05, "bc."], [1.66, 1.1, ".b"]] as const;
  for (const [i, x] of [-6.93, -5.86].entries())
    for (const [k, [y, size, row]] of boards.entries())
      for (const [j, what] of [...row].entries())
        if (what !== ".")
          prop(back, what === "p" ? "lounge/book-pile" : `lounge/books-${what}`, [x + (i ? 0.31 - j * 0.32 : j * 0.32 - 0.31), y, 0.2], what === "p" ? j : 0, size, ["#ffffff", "#e8cdb6", "#c4d4cc"][(k + i + j) % 3]);
  plant(back, [-6.6, 2.06, 0.2], 0.62);
  plant(back, [-5.72, 2.06, 0.2], 0.45);
  boxOfThings(back, [-6.1, 2.06, 0.2]);
  framed(back, "school", 0.6, [-6.98, 2.62], WALNUT);

  /* ---------- the west wall: records and the television, the piano, two arcade machines ---------- */
  const cabinet = put(left, [["lounge/sideboard", 0.72, 0, 0.27]])[0];
  put(left, [["lounge/record-player", 1.27, 0.516, 0.25, -0.05]]); // the TV hangs over it, see tv.ts
  // The console on the floor in front of it, with a lead to the beanbag
  box(left, [0.26, 0.06, 0.2], "gloss #55524d", [0.3, 0.03, 0.72], 0.014);
  box(left, [0.09, 0.02, 0.012], "gloss #a8503a", [0.33, 0.04, 0.822], 0.003);
  add(left, new T.TubeGeometry(new T.CatmullRomCurve3([[0.3, 0.82], [0.2, 1.05], [0.42, 1.2], [0.36, 1.4], [0.56, 1.43]].map(([x, z]) => new T.Vector3(x, 0.006, z))), 20, 0.004, 5), "rubber #26242a", [0, 0, 0]);
  solid(cabinet);
  solids.push({ x0: -7.34, x1: -6.95, z0: 0.3, z1: 0.7 }); // the guitar
  for (const [i, x] of [-3.32, -4.07].entries()) solid(arcade(left, x, i ? "toast" : "crumbs", sheet));
  // On the piano, which is in things.ts
  show(left, "notes", 0.4, [-1.72, 1.025, 0.4]).rotation.x = -0.14;
  put(left, [["lounge/book-pile", -2.2, 1.2, 0.2, 0.2, 0.8]]);
  plant(left, [-1.2, 1.2, 0.2], 0.42);

  taped(left, "bands", 0.54, [0.62, 2.24], 0.015); // over the TV
  framed(left, "fields", 0.38, [1.36, 2.52], "paint #e9dfc8");
  taped(left, "crayon", 0.32, [-0.4, 1.72], 0.05);
  framed(left, "friends", 0.86, [-1.22, 2.12], OAK);
  framed(left, "hills", 0.6, [-2.06, 2.42], "paint #e9dfc8");
  framed(left, "fern", 0.42, [-2.12, 1.76], OAK);
  taped(left, "noa", 0.17, [-0.62, 2.18], -0.08);
  taped(left, "swings", 0.17, [-0.4, 2.26], 0.07);
  taped(left, "film", 0.6, [-2.8, 2.34], 0.01);
  taped(left, "space", 0.66, [-4.86, 2.22], -0.012);
  const flag = new T.ShapeGeometry(new T.Shape([[0, 0], [1, 0.5], [0, 1]].map(([x, y]) => new T.Vector2(x, y))));
  show(left, "pennant", flag, [-4.4, 2.28, 0.012]).scale.set(1.15, 0.46, 1);

  /* ---------- games ---------- */
  const pingpong = put(things, [["lounge/pingpong", -3.9, 0, 2.75]])[0];
  solid(pingpong);
  const target = group(front, [0, 1.73, 0]);
  rod(target, 0.34, 0.03, "carpet #3d3a36", [0, 0, 0.018]).rotation.x = Math.PI / 2; // for the darts that miss
  rod(target, 0.228, 0.036, "rubber #1c1a1b", [0, 0, 0.045]).rotation.x = Math.PI / 2;
  show(target, "darts", new T.CircleGeometry(0.226, 40), [0, 0, 0.064]);
  dart(target, TEAL, [0.29, 0.13, 0.034]); // that one missed
  framed(front, "rules", 0.56, [-7.0, 1.95], OAK);

  /* ---------- study tables ---------- */
  for (const [i, { x, z }] of TABLES.entries()) solid(studyTable(group(things, [x, 0, z]), i, sheet));
  const chairs = ["lounge/chair", "school/chair", "lounge/chair", "lounge/chair", "school/chair", "lounge/chair", "lounge/chair", "school/chair"];
  for (const [i, { x, z, turn }] of SEATS.lounge.filter((s) => s.pose === "Desk").entries()) {
    prop(things, chairs[i], [x, 0, z - Math.cos(turn) * 0.05], turn + ((i * 7) % 5) * 0.05 - 0.1, 1, ["#ffffff", "#ffffff", "#7f958a", "#c08a70", "#ffffff", "#c9a07a", "#ffffff"][i % 7]);
    solids.push({ x0: x - 0.2, x1: x + 0.2, z0: z - 0.05, z1: z + 0.05 }); // not its back, or nobody fits between it and the wall
  }
  show(things, "comic", 0.2, [0.32, 0.012, 2.72]).rotation.set(-Math.PI / 2, 0, 0.7);

  furnishKitchen(things, right, solid, sheet);
  kilim(rugs, [6.45, -1.45], [0.62, 2.1], 15, ["#33463c", "#b7a37c", "#d8cbb0", "#8a4433", "#38424f"]);

  /* ---------- coats, bags and notices at the ends of that wall ---------- */
  box(right, [1.62, 0.11, 0.022], WALNUT, [-4.42, 1.78, 0.011], 0.006);
  for (let i = 0; i < 4; i++) {
    const hook = group(right, [HOOK.x + i * 0.44, HOOK.y, 0.02]);
    rod(hook, 0.006, 0.06, BRASS, [0, 0, 0.03]).rotation.x = Math.PI / 2;
    ball(hook, 0.011, BRASS, [0, 0.004, 0.062]);
    if (i === 3) put(hook, [["lounge/backpack", 0, -0.5, 0.17, 0, 0.9, "#566a78"]]);
  }
  put(right, [["lounge/skateboard", -4.1, 0.0, 0.2, 0.08]]);
  solids.push({ x0: HALL.x0 - 0.24, x1: HALL.x0, z0: -5.35, z1: -3.6 }); // the coats too, or you walk through them
  for (const [x, z] of [[0.12, 3.3], [6.45, 2.62]]) solids.push({ x0: x - 0.16, x1: x + 0.16, z0: z - 0.16, z1: z + 0.16 }); // bags on the floor, see pokes.ts

  /* ---------- Michael's corner ---------- */
  const { x: tx, z: tz } = TEACHER.lounge;
  kilim(rugs, [tx + 0.15, tz - 0.05], [2.1, 1.45], 27, ["#33393f", "#a5793c", "#d8cbb0", "#7f3b2f", "#3c5a58"], -0.35);
  const [easel, high] = put(things, [["lounge/easel", tx + 1.12, 0, tz - 0.62, -0.5], ["school/stool", tx - 0.82, 0, tz - 0.72, 0.4, [1, 0.72, 1]]]);
  show(easel, "sum", 0.66, [0, 0.89, 0.233]).rotation.x = -0.105;
  put(things, [["lounge/book-pile", tx - 0.82, 0.635, tz - 0.73, 0.3, 0.8], ["lounge/books-c", tx - 0.55, 0.0, tz - 1.05, 0.3], ["lounge/book-pile", tx + 0.62, 0, tz - 1.0, 1.2]]);
  mug(things, [tx - 0.8, 0.746, tz - 0.72], TEAL);
  solid(easel, high);

  /* ---------- flags and plants ---------- */
  bunting(right, -5.3, 5.3, 3.42);
  box(rugs, [1.25, 0.024, 0.62], "carpet #6b5a47", [3.1, 0.004, -5.05], 0.008);
  for (const [x, z, size, up] of PLANTS) {
    plant(things, [x, up, z], size);
    if (up) {
      rod(things, 0.15, 0.025, OAK, [x, up - 0.013, z]);
      for (const a of [0, 2.1, 4.2]) rod(things, 0.011, up, WALNUT, [x + Math.cos(a) * 0.1, up / 2 - 0.01, z + Math.sin(a) * 0.1], 0.013);
    }
    const r = Math.max(0.18, size * 0.2); // you brush past its outer leaves
    solids.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r });
  }
  for (const [x, size] of [[5.1, 0.42], [6.3, 0.5], [-1.2, 0.36]]) plant(back, [x, 0.57, 0.03], size);

  const cat = group(room, [DEN.x + 0.25, 0, DEN.z + 0.65], 0.5);
  cat.name = "cat"; // for pokes.ts
  cat.userData.moves = true;
  lying(things, [DEN.x + 0.25, 0, DEN.z + 0.65], 0.5, "#6d5560", [1.4, 1.35, 1.3]);
  prop(cat, "lounge/cat", [0, 0.085, 0]);
  solids.push({ x0: cat.position.x - 0.3, x1: cat.position.x + 0.3, z0: cat.position.z - 0.3, z1: cat.position.z + 0.3 });

  // What is on a wall hides with it, so each wall has its own two sheets
  for (const place of [things, back, front, left, right]) for (const paint of [ink, lit]) join(place, paint);
  for (const full of [things, cat]) merge(full, paints.inside);
  merge(rugs, paints.inside).castShadow = false;
  return cat;
}

/** Makes one mesh of all meshes below `root` with this material. */
function join(root: T.Object3D, paint: T.Material) {
  root.updateWorldMatrix(true, true);
  const all: T.Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof T.Mesh && node.material === paint) all.push(node);
  });
  if (all.length < 2) return;
  const toRoot = root.matrixWorld.clone().invert();
  const shapes = all.map(({ geometry, matrixWorld }) => geometry.applyMatrix4(toRoot.clone().multiply(matrixWorld)));
  for (const mesh of all) mesh.removeFromParent();
  add(root, mergeGeometries(shapes), paint, [0, 0, 0]).castShadow = false;
}

/** One of the big tables, with what people left on it. */
function studyTable(t: T.Object3D, which: number, { lay, show, lit }: Sheet) {
  prop(t, "lounge/table", [0, 0, 0]);
  const y = 0.741;
  laptop(t, [-0.68, 0.74, -0.4], 0, RUST);
  if (which) laptop(t, [0.68, 0.74, 0.4], Math.PI, OCHRE);
  else {
    // Those of the other table can be used, and get their screens from things.ts
    const lid = group(t, [-0.68, 0.852, -0.255]);
    lid.rotation.x = 0.28;
    show(lid, "essay", new T.PlaneGeometry(0.31, 0.19), [0, 0, -0.008], lit).rotation.y = Math.PI;
  }
  const papers = which
    ? ([["sums", -0.72, 0.36, 3.05], ["essay", -0.5, 0.42, 3.4], ["essay", 0.66, -0.4, 0.1], ["comic", 1.08, 0.36, 2.2]] as const)
    : ([["essay", 0.62, -0.38, 0.12], ["sums", 0.84, -0.33, -0.2], ["sums", -0.68, 0.44, 3.2], ["comic", 0.36, 0.1, 0.9]] as const);
  for (const [i, [name, x, z, turn]] of papers.entries()) lay(t, name, 0.21, [x, y + i * 0.0006, z], turn);
  put(t, which
    ? [["school/pen-cup", 0.02, y, 0.02, 1], ["lounge/book-pile", -1.08, y, 0.05, 1.4], ["lounge/notebook-open", 0.7, y, -0.2, 0.1], ["school/pencil", 0.42, y, -0.36, 0.7]]
    : [["school/pen-cup", 0.16, y, -0.12, 0.3], ["lounge/book-pile", 1.06, y, 0.12, 0.2], ["lounge/notebook-open", 0.68, y, 0.42, 3.1], ["lounge/books-c", -1.12, y, 0.2, 1.2], ["school/pencil", -0.42, y, 0.42, 2]]);
  mug(t, [-0.3, 0.74, -0.2], which ? CREAM : TEAL);
  mug(t, [0.38, 0.74, 0.32], which ? RUST : OCHRE);
  return t;
}

/** A rug with stepped diamonds, woven row by row. */
function kilim(to: T.Object3D, [x, z]: [number, number], [wide, deep]: [number, number], columns: number, [border, field, light, warm, cool]: string[], turn = 0) {
  const rug = group(to, [x, 0, z], turn);
  const along = wide > deep; // the pattern runs along the long side
  const size = (along ? deep : wide) / columns;
  const rows = Math.round((along ? wide : deep) / size);
  const middle = (columns - 1) / 2;
  const random = seeded(columns);
  const quads: Record<string, T.BufferGeometry[]> = {};
  const quad = (color: string, u: number, v: number, w: number, h: number) =>
    (quads[color] ??= []).push(new T.PlaneGeometry(along ? h : w, along ? w : h).rotateX(-Math.PI / 2).translate(along ? v : u, 0, along ? u : v));
  const edge = Math.ceil(columns / 24); // how wide the stripes round it are
  const each = columns - edge * 6; // rows of a diamond
  const at = (c: number, r: number) => {
    const rim = Math.min(c, columns - 1 - c, r, rows - 1 - r);
    if (rim < edge) return border;
    if (rim < edge * 2) return (Math.floor(c / edge) + Math.floor(r / edge)) % 3 ? cool : light;
    if (rim < edge * 3) return border;
    const step = Math.abs(c - middle) + Math.abs(((r - rows / 2 + each * 9.5) % each) - each / 2);
    const ring = Math.floor((step / each) * 11);
    return [warm, light, cool, cool, light, border, field, field, field, warm, cool][ring] ?? cool;
  };
  for (let r = 0; r < rows; r++) {
    const wool = Math.floor(random() * 3) * 0.018 - 0.018; // no two balls of wool have quite the same colour
    for (let c = 0, from = 0; c < columns; c++) {
      if (c < columns - 1 && at(c + 1, r) === at(from, r)) continue;
      const color = `#${new T.Color(at(from, r)).offsetHSL(0, 0, wool).getHexString()}`;
      quad(color, ((from + c + 1) / 2 - columns / 2) * size, (r + 0.5 - rows / 2) * size, (c + 1 - from) * size, size);
      from = c + 1;
    }
  }
  for (const s of [-1, 1]) for (let i = 0; i < columns * 2; i++) quad(light, (i + 0.5 - columns) * size * 0.5 + (random() - 0.5) * 0.01, s * ((rows * size) / 2 + 0.03), 0.012, 0.07);
  for (const [color, list] of Object.entries(quads)) add(rug, mergeGeometries(list), `carpet ${color}`, [0, 0.012, 0]);
  // Its underside is in the floor, so that it doesn't count as something standing there (light.ts)
  block(rug, along ? [rows * size, 0.06, wide === deep ? deep : columns * size] : [columns * size, 0.06, rows * size], `carpet ${border}`, [0, -0.0195, 0]);
}

/** A round rug of plaits sewn into rings, made from old clothes. */
function braided(to: T.Object3D, [x, z]: [number, number], radius: number) {
  const wool = ["#8d7f66", "#7d7059", "#6d6a5c", "#5d645c", "#7b5f4c", "#8d7f66", "#a08f70", "#6d6a5c", "#8a6a52", "#7d7059", "#5a5f5a"];
  const wide = radius / wool.length;
  for (const [i, color] of wool.entries()) {
    const [a, b] = [i * wide, (i + 1) * wide];
    const plait = [[b, -0.03], [b - 0.006, 0.009], [a + (i && 0.006), 0.009]].map(([r, y]) => new T.Vector2(r, y));
    add(to, new T.LatheGeometry(plait, 24 + i), `knit ${color}`, [x, 0, z]);
  }
}

/** Little flags on a line. */
function bunting(wall: T.Object3D, x0: number, x1: number, y: number) {
  const count = Math.round((x1 - x0) / 0.24);
  const line = (x: number) => y - 0.16 * Math.sin((((x - x0) / (x1 - x0)) * 3 % 1) * Math.PI);
  const points = Array.from({ length: count * 2 + 1 }, (_, i) => x0 + ((x1 - x0) * i) / count / 2);
  add(wall, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((x) => new T.Vector3(x, line(x), 0.05))), points.length * 2, 0.004, 4), `fabric ${CREAM}`, [0, 0, 0]);
  for (let i = 0; i < count; i++) {
    const [a, b] = [points[i * 2] + 0.02, points[i * 2 + 2] - 0.02];
    const flag = new T.Shape([[a, line(a)], [(a + b) / 2, line((a + b) / 2) - 0.21], [b, line(b)]].map(([x, h]) => new T.Vector2(x, h)));
    add(wall, new T.ShapeGeometry(flag), `fabric ${[RUST, CREAM, TEAL, OCHRE, GREEN][i % 5]}`, [0, 0, 0.052]).rotation.x = 0;
  }
}

/** An arcade machine with its back to a wall, and the pictures of a game on it. */
function arcade(wall: T.Object3D, x: number, game: "crumbs" | "toast", { show, lit }: Sheet) {
  const a = prop(wall, "lounge/arcade", [x, 0, 0.42]);
  show(a, `${game}-sign`, 0.63, [0, 1.662, 0.249], lit);
  show(a, `${game}-screen`, new T.PlaneGeometry(0.53, 0.4), [0, 1.288, 0.054], lit).rotation.x = -0.21;
  // Its side, from the back at the foot; a little smaller than art/props/lounge_hard.py has it
  const side = new T.Shape([[0.02, 0.01], [0.64, 0.01], [0.64, 0.76], [0.74, 0.87], [0.74, 0.93], [0.42, 1.07], [0.49, 1.48], [0.61, 1.56], [0.61, 1.75], [0.53, 1.78], [0.02, 1.78]].map(([z, y]) => new T.Vector2(z / 0.76, y / 1.8)));
  for (const s of [-1, 1]) {
    const picture = show(a, `${game}-side`, new T.ShapeGeometry(side), [s * 0.3475, 0, -0.38]);
    picture.rotation.y = -Math.PI / 2;
    picture.scale.set(0.76, 1.8, 1);
  }
  return a;
}

/** A cardboard box of board games. */
function boxOfThings(to: T.Object3D, [x, y, z]: Vec3) {
  for (const [i, [w, h, color]] of ([[0.36, 0.06, RUST], [0.33, 0.05, TEAL], [0.28, 0.055, OCHRE]] as const).entries())
    box(to, [w, h, w * 0.68], `card ${color}`, [x, y + 0.03 + i * 0.056, z], 0.004).rotation.y = i * 0.12 - 0.1;
}
