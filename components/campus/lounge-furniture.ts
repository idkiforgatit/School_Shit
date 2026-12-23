// What is in the lounge: a sofa corner, study tables, a games corner and a snack bar.
import * as T from "three";
import {
  add, ball, bookshelf, box, COLOR, drawn, footprint, glow, group, laptop, merge, mug, plant, poster, rod, stool, type Vec3, wallLights,
} from "./kit";
import { TEACHER, DEN, HOLES, SEATS, TABLES } from "./plan";
import type { Paints, Sides } from "./shell";
import { beanbag, cloth, curtains, cushion, pillow, rug } from "./soft";
import type { Solid } from "./walk";

const BRASS = "metal #c99a45";

/** Fills the lounge and returns the cat, which breathes. */
export function furnishLounge(room: T.Object3D, wall: Sides, solids: Solid[], paints: Paints, font: string) {
  const { cream, teal, coral, yellow, wood, oak, dark, purple } = COLOR;
  const things = group(room, [0, 0, 0]); // everything here that has a plain colour becomes one mesh
  const solid = (thing: T.Object3D) => solids.push(footprint(thing));
  const { x: teacherX, z: teacherZ } = TEACHER.lounge;

  /* ---------- on the walls ---------- */
  for (const [w, { x, width, high }] of [[wall.back, HOLES.north[0]], [wall.left, { ...HOLES.west[0], x: -HOLES.west[0].x }]] as const) curtains(w, x, width, high);
  for (const [x, seed] of [[-6.9, 41], [-5.85, 12]]) solid(bookshelf(wall.back, x, seed));
  poster(wall.left, -2.95, 1.75, 0.5, 0.7, yellow, coral);
  poster(wall.left, -4.05, 1.62, 0.44, 0.44, teal, cream, 8);
  // Between the windows to the street
  for (const [x, back, front, sides] of [[3.7, coral, cream, 3], [0, teal, yellow, 5], [-3.6, purple, cream, 8]] as const) poster(wall.front, x, 1.9, 0.62, 0.84, back, front, sides);
  for (const [w, long] of [[wall.back, 15], [wall.left, 11], [wall.right, 11], [wall.front, 15]] as const) wallLights(w, long, 3.62, paints.bulbs);

  // Record player on a cabinet
  const cabinet = group(wall.left, [-3.5, 0, 0.26]);
  for (const x of [-0.5, 0.5]) for (const z of [-0.12, 0.12]) rod(cabinet, 0.02, 0.14, dark, [x, 0.07, z], 0.03, 6);
  box(cabinet, [1.2, 0.42, 0.42], wood, [0, 0.35, 0], 0.015);
  for (const x of [-0.29, 0.29]) {
    box(cabinet, [0.54, 0.34, 0.02], oak, [x, 0.35, 0.21], 0.008);
    ball(cabinet, 0.018, BRASS, [x - Math.sign(x) * 0.2, 0.35, 0.23]);
  }
  box(cabinet, [0.44, 0.09, 0.34], teal, [0.24, 0.605, 0], 0.015);
  rod(cabinet, 0.14, 0.012, "gloss #1d191c", [0.2, 0.657, 0]);
  rod(cabinet, 0.045, 0.014, `paper ${coral}`, [0.2, 0.659, 0]);
  box(cabinet, [0.012, 0.012, 0.17], "metal #cfd3d6", [0.39, 0.675, 0.01], 0).rotation.y = -0.35;
  for (const [i, color] of [yellow, "#6a55a8", coral, "#4c8fd0", cream].entries())
    box(cabinet, [0.012, 0.26, 0.26], `paper ${color}`, [-0.46 + i * 0.035, 0.69, 0], 0).rotation.z = -0.14;
  mug(cabinet, [-0.1, 0.56, 0.08], coral);
  solid(cabinet);

  for (const [x, color, screen] of [[0.1, purple, "#7ff0df"], [1.05, coral, "#ffd98a"]] as const) solid(arcade(wall.left, x, color, screen));
  snackBar(wall.right, solid);

  /* ---------- the sofa corner ---------- */
  const den = group(things, [DEN.x, 0, DEN.z]);
  for (const [radius, y, color] of [[2.35, 0.012, cream], [2.2, 0.018, teal], [1.72, 0.022, "#4a979b"], [1.6, 0.026, teal], [0.95, 0.03, "#d9a83f"], [0.88, 0.034, "#3c8f95"]] as const)
    rug(den, radius, `carpet ${color}`, [0, y, -1.45], 0.82);

  // Sofa
  const sofa = group(den, [0, 0, -2.95]);
  const [frame, seat] = ["fabric #cf8d2a", "fabric #e0a53e"];
  for (const x of [-0.95, 0.95]) for (const z of [-0.3, 0.32]) rod(sofa, 0.024, 0.12, wood, [x, 0.06, z], 0.034);
  box(sofa, [2.2, 0.2, 0.86], frame, [0, 0.21, 0], 0.045);
  cushion(sofa, [2.24, 0.64, 0.25], frame, [0, 0.55, -0.42], [14, 7, 3.4], 6).rotation.x = -0.14;
  for (const s of [-1, 1]) {
    cushion(sofa, [0.24, 0.53, 0.93], frame, [s * 1.08, 0.36, 0], [3.4, 5, 9]);
    cushion(sofa, [0.965, 0.2, 0.75], seat, [s * 0.485, 0.365, 0.07], [12, 3, 9]);
    cushion(sofa, [0.95, 0.44, 0.19], seat, [s * 0.485, 0.66, -0.3], [9, 6, 2.8]).rotation.x = -0.2;
  }
  pillow(sofa, 0.4, `knit ${coral}`, [-0.8, 0.62, -0.12]).rotation.set(-0.35, 0.45, 0.25);
  pillow(sofa, 0.36, "fabric #7a62b8", [0.8, 0.6, -0.12]).rotation.set(-0.3, -0.5, -0.3);
  // A blanket over the arm
  const over = new T.CatmullRomCurve3([[0.945, 0.46], [0.95, 0.58], [1.0, 0.645], [1.1, 0.655], [1.195, 0.61], [1.225, 0.46], [1.235, 0.24]].map(([x, y]) => new T.Vector3(x, y, 0)));
  for (const [color, from, to, out] of [[cream, 0, 1, 0], [coral, 0.86, 0.92, 0.004], [coral, 0.95, 0.965, 0.004]] as const)
    cloth(sofa, `knit ${color}`, [10, color === cream ? 18 : 3], [0.48, 0.75 * (to - from)], (u, v): Vec3 => {
      const t = from + (to - from) * v;
      const { x, y } = over.getPointAt(t);
      return [x + out + Math.sin(u * 14) * 0.008 * t, y + out + Math.sin(u * 9 + 1) * 0.006 * t, 0.08 + (0.5 - u) * (0.48 + 0.03 * t)];
    });

  solid(sofa);

  for (const [seat, color] of [[SEATS.lounge[1], purple], [SEATS.lounge[4], coral]] as const) {
    const bag = group(things, [seat.x, 0, seat.z], seat.turn);
    beanbag(bag, `fabric ${color}`);
    const [x, z] = [seat.x - Math.sin(seat.turn) * 0.15, seat.z - Math.cos(seat.turn) * 0.15];
    solids.push({ x0: x - 0.45, x1: x + 0.45, z0: z - 0.45, z1: z + 0.45 });
  }

  // Low table with pizza, mugs and a book
  const table = group(den, [0, 0, -1]);
  rod(table, 0.52, 0.035, oak, [0, 0.382, 0]);
  rod(table, 0.43, 0.05, wood, [0, 0.34, 0]);
  for (const a of [0.8, 2.4, 3.9, 5.5])
    rod(table, 0.025, 0.36, wood, [Math.cos(a) * 0.36, 0.17, Math.sin(a) * 0.36], 0.035, 6);
  const pizza = group(table, [-0.12, 0.4, 0.1], 0.3);
  box(pizza, [0.4, 0.03, 0.4], "paper #d9b98c", [0, 0.015, 0], 0.004);
  box(pizza, [0.4, 0.4, 0.012], "paper #f3e6d0", [0, 0.2, -0.26], 0.004).rotation.x = -0.35;
  const slices = (radius: number, y: number, color: string) =>
    add(pizza, new T.CylinderGeometry(radius, radius, 0.02, 28, 1, false, 0.5, Math.PI * 1.74), color, [0, y, 0]);
  slices(0.175, 0.04, "stone #c98540");
  slices(0.15, 0.046, "stone #f0bd55");
  for (let i = 0; i < 6; i++) rod(pizza, 0.022, 0.006, "leather #b23a2e", [Math.sin(i + 0.75) * 0.095, 0.058, Math.cos(i + 0.75) * 0.095]);
  for (const [x, z, color] of [[0.24, 0.24, coral], [0.33, -0.12, "#4c8fd0"], [-0.36, -0.2, yellow]] as const) mug(table, [x, 0.4, z], color);
  solid(table);

  // Lamp next to the sofa
  const lamp = group(den, [-1.42, 0, -3.1]);
  rod(lamp, 0.15, 0.03, BRASS, [0, 0.015, 0], 0.14);
  rod(lamp, 0.012, 1.5, BRASS, [0, 0.77, 0]);
  rod(lamp, 0.2, 0.26, glow("#ffd9a0", 0.9), [0, 1.58, 0], 0.13).castShadow = false;
  solid(lamp);

  /* ---------- study tables ---------- */
  for (const [i, { x, z }] of TABLES.entries()) solid(studyTable(things, x, z, i));
  for (const seat of SEATS.lounge)
    if (seat.pose === "Desk") solid(stool(things, seat.x, seat.z - Math.cos(seat.turn) * 0.04, seat.z < TABLES[0].z ? coral : teal));
  // Backpack against the desk
  const bag = group(things, [0.18, 0, 3.6], 1.1);
  cushion(bag, [0.32, 0.43, 0.22], `fabric ${teal}`, [0, 0.21, 0], [5, 5, 3.4]).rotation.x = -0.12;
  cushion(bag, [0.24, 0.19, 0.1], "fabric #38929a", [0, 0.14, 0.12], [6, 6, 3], 4).rotation.x = -0.12;

  /* ---------- games ---------- */
  rug(things, 2.5, "carpet #c98f6a", [-3.9, 0.01, 2.75], 0.72);
  rug(things, 2.4, "carpet #7a3b52", [-3.9, 0.014, 2.75], 0.715);
  solid(pingPong(things, -3.9, 2.75));

  // Michael's corner: an easel with a sum on it, and a stack of books
  const easel = group(things, [teacherX + 1.05, 0, teacherZ - 0.55], -0.45);
  for (const s of [-1, 1]) rod(easel, 0.018, 1.5, wood, [s * 0.3, 0.74, 0], 0.018, 6).rotation.z = s * 0.1;
  rod(easel, 0.018, 1.5, wood, [0, 0.72, -0.24], 0.018, 6).rotation.x = 0.32;
  box(easel, [0.86, 0.62, 0.04], oak, [0, 1.12, 0.03], 0.012);
  const sum = drawn(400, 280, (g) => {
    g.fillStyle = "#1f4a48";
    g.fillRect(0, 0, 400, 280);
    g.textAlign = "center";
    g.font = `600 92px ${font}`;
    g.fillStyle = "#fdf4df";
    g.fillText("3x = 12", 200, 125);
    g.fillStyle = "#ffd98a";
    g.fillText("x = ?", 200, 228);
  });
  const chalk = new T.MeshBasicMaterial({ map: sum, toneMapped: false });
  add(easel, new T.PlaneGeometry(0.78, 0.54), chalk, [0, 1.12, 0.052]).castShadow = false;
  solid(easel);
  const pile = group(things, [teacherX - 0.75, 0, teacherZ - 0.9]);
  for (const [i, [w, color, turn]] of ([[0.3, purple, 0], [0.28, yellow, 0.3], [0.24, coral, -0.2]] as const).entries())
    box(pile, [w, 0.055, w * 0.74], color, [0, 0.03 + i * 0.055, 0], 0.008).rotation.y = turn;
  rug(things, 1.25, `carpet ${yellow}`, [teacherX + 0.2, 0.014, teacherZ], 0.8);
  rug(things, 1.12, "carpet #d8962f", [teacherX + 0.2, 0.02, teacherZ], 0.78);

  for (const [x, z, size] of [[6.95, -4.95, 1.35], [-6.95, 4.9, 1.3], [6.95, 4.9, 1.2], [-0.05, 4.95, 1.15], [-4.95, -4.85, 0.95]]) {
    plant(things, [x, 0, z], size);
    solids.push({ x0: x - 0.2, x1: x + 0.2, z0: z - 0.2, z1: z + 0.2 });
  }

  const cat = group(room, [DEN.x + 0.25, 0, DEN.z + 0.65], 0.5);
  sleepingCat(cat);
  solid(cat);

  for (const full of [things, cat]) merge(full, paints.inside);
  return cat;
}

/** A big table with a place on each side for two. */
function studyTable(to: T.Object3D, x: number, z: number, which: number) {
  const { oak, wood, coral, yellow, blue, purple } = COLOR;
  const t = group(to, [x, 0, z]);
  box(t, [2.7, 0.06, 1.36], oak, [0, 0.71, 0], 0.015);
  box(t, [2.4, 0.09, 1.06], wood, [0, 0.64, 0], 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(t, [0.09, 0.6, 0.09], wood, [sx * 1.17, 0.3, sz * 0.5], 0.012);
  laptop(t, [-0.68, 0.74, -0.4], 0, coral);
  if (which) laptop(t, [0.68, 0.74, 0.4], Math.PI, yellow);
  for (const [px, pz, turn] of [[0.62, -0.38, 0.12], [0.82, -0.36, -0.18], [-0.7, 0.42, 0.1]]) box(t, [0.21, 0.006, 0.29], "paper #fbf5e8", [px, 0.744 + px * 0.002, pz], 0).rotation.y = turn;
  rod(t, 0.045, 0.11, `gloss ${coral}`, [0.1, 0.795, 0.05], 0.05);
  for (const [i, color] of [yellow, blue, "#58a85f"].entries()) rod(t, 0.007, 0.19, color, [0.085 + i * 0.016, 0.86, 0.05], 0.007, 5).rotation.z = 0.2 - i * 0.2;
  for (const [i, color] of [purple, yellow, coral].entries()) box(t, [0.28, 0.045, 0.2], color, [which ? -1.05 : 1.08, 0.765 + i * 0.045, 0.02], 0.008).rotation.y = i * 0.3 - 0.2;
  mug(t, [-0.3, 0.74, -0.15], blue);
  mug(t, [0.36, 0.74, 0.3], yellow);
  const lamp = group(t, [-0.12, 0.74, 0.02]);
  rod(lamp, 0.07, 0.016, `gloss ${yellow}`, [0, 0.008, 0], 0.062);
  rod(lamp, 0.008, 0.3, BRASS, [0.03, 0.15, 0]).rotation.z = -0.2;
  rod(lamp, 0.08, 0.1, `gloss ${yellow}`, [0.03, 0.32, 0], 0.035).rotation.z = 0.35;
  return t;
}

function pingPong(to: T.Object3D, x: number, z: number) {
  const { teal, coral } = COLOR;
  const [white, dark] = ["#fdf4df", "dull #3a2f38"];
  const t = group(to, [x, 0, z]);
  box(t, [2.74, 0.045, 1.52], `gloss ${teal}`, [0, 0.74, 0], 0.008);
  for (const s of [-1, 1]) {
    box(t, [2.74, 0.004, 0.025], white, [0, 0.764, s * 0.747], 0);
    box(t, [0.025, 0.004, 1.52], white, [s * 1.357, 0.764, 0], 0);
    for (const q of [-1, 1]) box(t, [0.07, 0.72, 0.07], dark, [s * 1.1, 0.36, q * 0.55], 0.01);
    box(t, [0.05, 0.05, 1.1], dark, [s * 1.1, 0.2, 0], 0);
    rod(t, 0.014, 0.18, dark, [0, 0.84, s * 0.78], 0.014, 6);
    // a bat on each side
    const bat = group(t, [s * 0.95, 0.775, s * 0.32], s * 0.7);
    rod(bat, 0.085, 0.014, `leather ${s < 0 ? coral : "#2d3144"}`, [0, 0, 0]);
    box(bat, [0.1, 0.022, 0.028], COLOR.oak, [0.125, 0, 0], 0.006);
  }
  box(t, [2.74, 0.004, 0.012], white, [0, 0.764, 0], 0);
  box(t, [0.008, 0.14, 1.52], "fabric #e9dcc4", [0, 0.845, 0], 0);
  box(t, [0.014, 0.018, 1.54], white, [0, 0.92, 0], 0);
  ball(t, 0.024, "#ffb35c", [-0.55, 0.79, 0.1]);
  return t;
}

/** An arcade machine with its back to a wall. */
function arcade(wall: T.Object3D, x: number, color: string, light: string) {
  const { yellow, coral, blue } = COLOR;
  const dark = "gloss #2d2430";
  const a = group(wall, [x, 0, 0.42]);
  box(a, [0.72, 0.86, 0.72], `gloss ${color}`, [0, 0.45, 0], 0.02);
  box(a, [0.72, 1, 0.42], `gloss ${color}`, [0, 1.36, -0.15], 0.02);
  box(a, [0.74, 0.26, 0.56], `gloss ${color}`, [0, 1.79, -0.06], 0.03);
  box(a, [0.62, 0.17, 0.02], glow(light, 1.1), [0, 1.79, 0.225], 0.01).castShadow = false;
  box(a, [0.66, 0.06, 0.36], dark, [0, 0.93, 0.19], 0.015).rotation.x = 0.16;
  box(a, [0.6, 0.54, 0.04], dark, [0, 1.31, 0.07], 0.01).rotation.x = -0.14;
  const game = drawn(160, 140, (g) => {
    g.fillStyle = "#241a3a";
    g.fillRect(0, 0, 160, 140);
    const row = (y: number, shape: string, ink: string) => {
      g.fillStyle = ink;
      for (let i = 0; i < 6; i++) shape.split("/").forEach((bits, r) => [...bits].forEach((b, c) => b === "1" && g.fillRect(14 + i * 23 + c * 3, y + r * 3, 3, 3)));
    };
    row(18, "01010/11111/10101/11111/01010", "#ef8fa3");
    row(42, "10001/11111/10101/11111/10001", light);
    g.fillStyle = "#fdf4df";
    g.fillRect(74, 86, 3, 9);
    g.fillRect(68, 118, 24, 6);
    g.fillRect(77, 112, 6, 6);
  });
  const screen = add(a, new T.PlaneGeometry(0.52, 0.46), new T.MeshBasicMaterial({ map: game, toneMapped: false }), [0, 1.313, 0.094]);
  screen.rotation.x = -0.14;
  screen.castShadow = false;
  rod(a, 0.01, 0.09, "metal #cfd6dd", [-0.17, 0.99, 0.2]);
  ball(a, 0.032, `gloss ${coral}`, [-0.17, 1.045, 0.2]);
  for (const [i, c] of [yellow, coral, blue].entries()) rod(a, 0.024, 0.02, `gloss ${c}`, [0.03 + i * 0.075, 0.972 - i * 0.002, 0.2 - (i % 2) * 0.03], 0.024, 8);
  box(a, [0.2, 0.26, 0.01], dark, [0, 0.42, 0.365], 0);
  return a;
}

/** Fridge, counter and drinks machine along a wall. */
function snackBar(wall: T.Object3D, solid: (thing: T.Object3D) => void) {
  const { cream, teal, coral, yellow, wood, oak, dark, blue, purple } = COLOR;
  const fridge = group(wall, [-3.05, 0, 0.38]);
  box(fridge, [0.8, 1.86, 0.7], "gloss #8fc4b8", [0, 0.96, 0], 0.06);
  box(fridge, [0.8, 0.012, 0.702], "#47796f", [0, 1.28, 0.002], 0);
  for (const [y, h] of [[1.5, 0.26], [1, 0.36]]) box(fridge, [0.03, h, 0.04], "metal #d5dade", [-0.32, y, 0.37], 0.012);
  for (const [x, y, c] of [[0.1, 1.6, coral], [0.22, 1.48, yellow], [0.02, 1.02, purple], [0.2, 0.92, blue]] as const) box(fridge, [0.09, 0.09, 0.012], `gloss ${c}`, [x, y, 0.354], 0.004);
  solid(fridge);

  const bar = group(wall, [-1.1, 0, 0.36]);
  box(bar, [2.9, 0.84, 0.62], teal, [0, 0.48, 0], 0.015);
  box(bar, [2.92, 0.08, 0.56], dark, [0, 0.04, 0], 0);
  box(bar, [3, 0.06, 0.72], oak, [0, 0.93, 0.02], 0.015);
  for (let i = 0; i < 4; i++) {
    box(bar, [0.66, 0.68, 0.02], "#38929a", [-1.08 + i * 0.72, 0.5, 0.315], 0.01);
    ball(bar, 0.02, BRASS, [-0.84 + i * 0.72 - (i % 2) * 0.48, 0.74, 0.335]);
  }
  // coffee machine, fruit, a cake and mugs
  box(bar, [0.36, 0.4, 0.34], `gloss ${coral}`, [-1.1, 1.16, -0.02], 0.04);
  box(bar, [0.26, 0.16, 0.12], "gloss #2d2430", [-1.1, 1.1, 0.13], 0.01);
  box(bar, [0.3, 0.012, 0.16], "metal #cfd6dd", [-1.1, 0.966, 0.2]);
  mug(bar, [-1.1, 0.97, 0.22], cream);
  add(bar, new T.LatheGeometry([[0, 0], [0.09, 0], [0.1, 0.012], [0.17, 0.06], [0.19, 0.1], [0.18, 0.1], [0.15, 0.06], [0, 0.03]].map(([r, y]) => new T.Vector2(r, y)), 28), `gloss ${cream}`, [-0.35, 0.96, 0.08]);
  for (const [x, z, c] of [[-0.4, 0.04, "#e2654f"], [-0.29, 0.06, "#efb13c"], [-0.35, 0.15, "#7fb069"], [-0.36, 0.06, "#ffb35c"]] as const) ball(bar, 0.062, `gloss ${c}`, [x, 1.07 + (c === "#ffb35c" ? 0.05 : 0), z]);
  rod(bar, 0.07, 0.12, `gloss ${cream}`, [0.42, 1.02, 0.05], 0.025);
  rod(bar, 0.19, 0.016, `gloss ${cream}`, [0.42, 1.09, 0.05], 0.2);
  rod(bar, 0.15, 0.09, "stone #7a4a36", [0.42, 1.143, 0.05]);
  ball(bar, 0.156, "#ef8fa3", [0.42, 1.19, 0.05], [1, 0.16, 1]);
  for (let i = 0; i < 5; i++) ball(bar, 0.02, `gloss ${coral}`, [0.42 + Math.cos(i * 1.257) * 0.1, 1.225, 0.05 + Math.sin(i * 1.257) * 0.1]);
  for (const [i, c] of [yellow, blue, coral].entries()) mug(bar, [0.95 + i * 0.13, 0.96, 0.1 - (i % 2) * 0.12], c);
  solid(bar);
  for (const y of [1.62, 2.05]) {
    box(wall, [2.3, 0.04, 0.24], wood, [-1.1, y, 0.13], 0.008);
    for (let i = 0; i < 9; i++) {
      const c = [cream, coral, yellow, blue, purple][(i * 3 + (y > 2 ? 1 : 0)) % 5];
      if ((i + (y > 2 ? 2 : 0)) % 4) mug(wall, [-2.08 + i * 0.245, y + 0.02, 0.13], c);
      else {
        rod(wall, 0.05, 0.17, `gloss ${c}`, [-2.08 + i * 0.245, y + 0.105, 0.13]);
        rod(wall, 0.052, 0.03, oak, [-2.08 + i * 0.245, y + 0.2, 0.13]);
      }
    }
  }

  const machine = group(wall, [0.95, 0, 0.4]);
  box(machine, [0.92, 1.9, 0.74], `gloss ${coral}`, [0, 0.97, 0], 0.03);
  box(machine, [0.6, 1.24, 0.02], glow("#ffe9c0", 0.75), [-0.1, 1.18, 0.368], 0.01).castShadow = false;
  for (let r = 0; r < 4; r++) {
    box(machine, [0.58, 0.02, 0.05], dark, [-0.1, 0.64 + r * 0.3, 0.385], 0);
    for (let i = 0; i < 5; i++) rod(machine, 0.034, 0.14, `gloss ${[teal, yellow, purple, blue, "#58a85f"][(i + r * 2) % 5]}`, [-0.32 + i * 0.11, 0.72 + r * 0.3, 0.392]);
  }
  box(machine, [0.14, 0.24, 0.02], dark, [0.33, 1.32, 0.372], 0.006);
  box(machine, [0.6, 0.18, 0.02], dark, [-0.1, 0.32, 0.372], 0.006);
  solid(machine);
}

function sleepingCat(cat: T.Object3D) {
  const fur = "#f3ead8";
  const patch = "#d9934f";
  cushion(cat, [0.72, 0.13, 0.66], "fabric #7a62b8", [0, 0.05, 0], [2.6, 2.4, 2.6]);
  ball(cat, 0.17, fur, [0, 0.14, 0], [1.2, 0.62, 0.95]);
  ball(cat, 0.1, patch, [-0.07, 0.19, -0.03], [1.1, 0.6, 1]);
  ball(cat, 0.085, fur, [0.15, 0.15, 0.1], [1.05, 0.9, 1]);
  for (const s of [-1, 1]) rod(cat, 0.028, 0.05, patch, [0.15 + s * 0.045, 0.235, 0.09], 0.002, 5);
  for (let i = 0; i < 7; i++) {
    const a = 2.9 - i * 0.32;
    ball(cat, 0.036, i > 4 ? patch : fur, [Math.cos(a) * 0.21, 0.1, Math.sin(a) * 0.18]);
  }
}
