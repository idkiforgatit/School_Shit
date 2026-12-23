// What is in the classroom and in the hall.
import * as T from "three";
import {
  add, ball, block, books, box, COLOR, drawn, footprint, globe, group, laptop, merge, mug, plant, poster, rod, seeded, stool, wallLights,
} from "./kit";
import { TEACHER, CLASS_X, HALL, HOUSE, INNER, SEATS } from "./plan";
import { type Paints, type Sides, sign } from "./shell";
import { cushion, rug } from "./soft";
import type { Solid } from "./walk";

const BOARD = { x: 0.6, y: 2.2, width: 4.2, height: 2.62, color: "#1f4a48" };
const { cream, teal, coral, yellow, wood, oak, dark, purple, blue, plum } = COLOR;
const STEEL = "dull #4a4350";

/** Fills the classroom and returns how to write on the board. */
export function furnishClass(room: T.Object3D, wall: Sides, solids: Solid[], paints: Paints, font: string) {
  const things = group(room, [CLASS_X, 0, 0]);
  const solid = (thing: T.Object3D) => solids.push(footprint(thing));
  const teacherX = TEACHER.class.x - CLASS_X;

  /* ---------- the board wall ---------- */
  const board = group(wall.back, [BOARD.x, 0, 0]);
  box(board, [BOARD.width + 0.24, BOARD.height + 0.24, 0.1], oak, [0, BOARD.y, 0.05], 0.02);
  const surface = new T.MeshBasicMaterial({ color: BOARD.color, toneMapped: false });
  add(board, new T.PlaneGeometry(BOARD.width, BOARD.height), surface, [0, BOARD.y, 0.11]).castShadow = false;
  box(board, [3.6, 0.05, 0.2], oak, [0, 0.86, 0.12], 0.015);
  for (const [x, color] of [[-1, "#fdf4df"], [-0.85, "#ffd98a"], [-0.72, "#ef8fa3"]] as const)
    rod(board, 0.011, 0.09, `paper ${color}`, [x, 0.897, 0.15]).rotation.z = Math.PI / 2;
  box(board, [0.2, 0.03, 0.08], wood, [1.2, 0.93, 0.15], 0.008);
  box(board, [0.2, 0.03, 0.08], "carpet #6f6a75", [1.2, 0.9, 0.15], 0.006);

  // Clock above Michael, with twelve sides, one for each hour
  const clock = group(wall.back, [teacherX, 3.05, 0.05]);
  for (const [radius, deep, color] of [[0.36, 0.1, `gloss ${yellow}`], [0.31, 0.11, "#fdf4df"], [0.02, 0.15, dark]] as const)
    rod(clock, radius, deep, color, [0, 0, 0], radius, 12).rotation.x = Math.PI / 2;
  box(clock, [0.03, 0.2, 0.02], dark, [0, 0.09, 0.07], 0);
  box(clock, [0.14, 0.03, 0.02], dark, [0.06, 0, 0.07], 0);
  poster(wall.back, 3.75, 2.55, 0.8, 1.05, coral, cream, 3);
  poster(wall.back, 4.7, 2.3, 0.7, 0.9, blue, yellow, 5);
  poster(wall.back, -4.4, 2.3, 0.8, 1.05, teal, yellow, 6);

  /* ---------- the other walls ---------- */
  const shelf = group(wall.right, [0, 0, 0.24]);
  box(shelf, [6.3, 0.62, 0.05], "#4d2c22", [0, 0.35, -0.2], 0);
  for (const y of [0.06, 0.69]) box(shelf, [6.4, 0.07, 0.46], oak, [0, y, 0], 0.015);
  const random = seeded(7);
  for (let i = 0; i < 6; i++) {
    box(shelf, [0.07, 0.6, 0.44], wood, [-3.15 + i * 1.26, 0.37, 0], 0.012);
    if (i < 5) books(group(shelf, [-3.08 + i * 1.26, 0.1, 0.04], 0, 1.25), 0.72 + (i % 2) * 0.2, 0.38, random);
  }
  globe(shelf, 0.17, [-0.2, 0.725, 0]);
  plant(shelf, [1.1, 0.72, 0], 0.55);
  plant(shelf, [-2.7, 0.72, 0], 0.5);
  solid(shelf);

  for (const [x, back, front, sides] of [[-1.1, yellow, coral, 3], [0, teal, cream, 4], [1.1, purple, yellow, 5], [2.2, coral, cream, 6], [3.3, blue, cream, 8]] as const)
    poster(wall.left, x, 1.95, 0.8, 1, back, front, sides);

  // Cubbies with coloured bins under the windows to the street
  const cubbies = group(wall.front, [0.2, 0, 0.2]);
  for (const y of [0.05, 0.42, 0.8]) box(cubbies, [8.4, 0.05, 0.38], oak, [0, y, 0], 0);
  box(cubbies, [8.4, 0.78, 0.03], "#4d2c22", [0, 0.42, -0.17], 0);
  for (let i = 0; i <= 14; i++) box(cubbies, [0.05, 0.78, 0.37], wood, [-4.18 + i * 0.597, 0.42, 0], 0);
  for (let i = 0; i < 28; i++)
    if (i % 5 !== 3) box(cubbies, [0.44, 0.23, 0.3], `carpet ${[teal, coral, yellow, blue, purple][(i * 3) % 5]}`, [-3.88 + (i % 14) * 0.597, i < 14 ? 0.19 : 0.56, 0.02], 0.02);
  for (const [x, height, color] of [[-3.4, 0.26, coral], [-0.6, 0.2, purple], [2.6, 0.3, yellow]] as const) box(cubbies, [0.36, height, 0.28], `paper ${color}`, [x, 0.83 + height / 2, 0], 0.02);
  solid(cubbies);

  for (const [w, long] of [[wall.back, 11], [wall.left, 11], [wall.right, 11], [wall.front, 11]] as const) wallLights(w, long, 3.7, paints.bulbs);

  /* ---------- on the floor ---------- */
  for (const [i, { x, z }] of SEATS.class.entries()) {
    const d = group(things, [x - CLASS_X, 0, z - 0.52]);
    box(d, [1.25, 0.05, 0.58], oak, [0, 0.715, 0], 0.015);
    box(d, [1.05, 0.12, 0.46], wood, [0, 0.63, 0], 0.01);
    for (const sx of [-1, 1]) {
      for (const at of [-0.2, 0.2]) rod(d, 0.02, 0.66, STEEL, [sx * 0.55, 0.36, at]);
      rod(d, 0.022, 0.5, STEEL, [sx * 0.55, 0.035, 0]).rotation.x = Math.PI / 2;
    }
    if (i === 2) laptop(d, [0, 0.74, 0.02], Math.PI, coral);
    else for (const s of [-1, 1]) box(d, [0.19, 0.012, 0.26], "paper #fbf5e8", [s * 0.098, 0.748, 0.02], 0).rotation.z = s * 0.04;
    box(d, [0.2, 0.04, 0.26], [purple, yellow, teal, coral, blue, purple][i], [i % 2 ? 0.45 : -0.45, 0.76, 0], 0.006).rotation.y = 0.15;
    rod(d, 0.008, 0.17, yellow, [0.27, 0.75, -0.08], 0.008, 5).rotation.set(Math.PI / 2, 0, 0.5);
    solid(d);
    solid(stool(things, x - CLASS_X, z + 0.04, i % 2 ? teal : coral));
    if (i % 3 === 0) cushion(things, [0.3, 0.4, 0.2], `fabric ${[teal, purple][i % 2]}`, [x - CLASS_X + 0.85, 0.19, z - 0.4], [5, 5, 3.4]).rotation.y = 0.4;
  }

  // Michael's desk
  const front = group(things, [3.5, 0, HOUSE.z0 + 1.25], -0.25);
  box(front, [1.7, 0.06, 0.75], oak, [0, 0.74, 0], 0.015);
  for (const s of [-1, 1]) box(front, [0.42, 0.68, 0.64], wood, [s * 0.58, 0.37, 0], 0.012);
  box(front, [0.8, 0.4, 0.03], wood, [0, 0.5, 0.26], 0);
  laptop(front, [-0.1, 0.77, 0], 0, teal);
  for (const [i, color] of [purple, yellow, coral, teal].entries()) box(front, [0.3, 0.05, 0.21], color, [0.55, 0.795 + i * 0.05, 0.02], 0.008).rotation.y = i * 0.25 - 0.3;
  ball(front, 0.045, `gloss ${coral}`, [0.55, 1.01, 0.02], [1, 0.9, 1]);
  rod(front, 0.003, 0.03, wood, [0.55, 1.058, 0.02], 0.003, 5).rotation.z = 0.2;
  mug(front, [-0.55, 0.77, 0.12], blue);
  solid(front);

  for (const [radius, y, color] of [[1.25, 0.014, teal], [1, 0.02, "#4a979b"]] as const) rug(things, radius, `carpet ${color}`, [teacherX, y, TEACHER.class.z + 0.25]);
  for (const [x, z, size] of [[-4.95, -4.95, 1.4], [4.95, -4.95, 1.3], [-4.95, 4.95, 1.2]]) {
    plant(things, [x, 0, z], size);
    solids.push({ x0: CLASS_X + x - 0.2, x1: CLASS_X + x + 0.2, z0: z - 0.2, z1: z + 0.2 });
  }

  merge(things, paints.inside);
  return (lines: string[]) => {
    surface.map?.dispose();
    surface.map = drawn(1024, 640, (g) => {
      g.fillStyle = BOARD.color;
      g.fillRect(0, 0, 1024, 640);
      g.font = `600 150px ${font}`;
      g.textBaseline = "middle";
      const left = lines.map((line) => g.measureText(line.split("=")[0]).width);
      lines.forEach((line, i) => {
        g.fillStyle = i === lines.length - 1 ? "#ffd98a" : "#fdf4df";
        g.fillText(line, 100 + Math.max(...left) - left[i], 130 + i * 190);
      });
    });
    surface.color.set("#ffffff");
    surface.needsUpdate = true;
  };
}

/** Fills the hall. Its left wall is the one to the lounge. */
export function furnishHall(room: T.Object3D, wall: Sides, solids: Solid[], paints: Paints, font: string) {
  const things = group(room, [HALL.x, 0, 0]);
  const solid = (thing: T.Object3D) => solids.push(footprint(thing));
  const wide = HALL.x1 - HALL.x0 - INNER * 2;

  const tile = wide / 5;
  const rows = Math.round((HOUSE.z1 - HOUSE.z0) / tile);
  const deep = (HOUSE.z1 - HOUSE.z0) / rows;
  for (let i = 0; i < 5; i++)
    for (let k = 0; k < rows; k++)
      block(things, [tile - 0.006, 0.05, deep - 0.006], (i + k) % 2 ? "terrazzo #ead9c0" : "terrazzo #cf8d74", [(i - 2) * tile, -0.025, HOUSE.z0 + (k + 0.5) * deep]);
  // The ends of the hall are part of the long outer walls, in the hall's own colours
  for (const [w, x] of [[wall.back, HALL.x], [wall.front, -HALL.x]] as const)
    for (const s of [-1, 1]) {
      box(w, [0.3, 3.7, 0.014], "wall #e6bd92", [x + s * 1.21, 1.85, 0.007], 0);
      box(w, [0.3, 1.1, 0.02], teal, [x + s * 1.21, 0.55, 0.01], 0);
      box(w, [0.3, 0.06, 0.034], cream, [x + s * 1.21, 1.13, 0.017], 0);
    }

  // Along these walls x runs from the street to the yard on the left, and the other way on the right
  const lockers = group(wall.left, [1.5, 0, 0.23]);
  for (let i = 0; i < 8; i++) {
    const x = -2.1 + i * 0.6;
    const color = `gloss ${[teal, coral, yellow, purple, blue][i % 5]}`;
    box(lockers, [0.6, 1.75, 0.42], STEEL, [x, 0.95, -0.01], 0);
    box(lockers, [0.57, 1.7, 0.03], color, [x, 0.95, 0.21], 0.012);
    for (const y of [1.5, 1.545, 1.59, 1.635]) block(lockers, [0.24, 0.014, 0.008], dark, [x, y, 0.2235]);
    box(lockers, [0.05, 0.14, 0.006], STEEL, [x + 0.2, 1.05, 0.2255], 0);
    rod(lockers, 0.009, 0.1, "metal #d5dade", [x + 0.2, 1.05, 0.243]);
  }
  box(lockers, [4.85, 0.08, 0.42], dark, [0, 0.04, 0], 0);
  box(lockers, [4.84, 0.02, 0.45], STEEL, [0, 1.835, 0], 0);
  for (const [x, w, color] of [[-1.7, 0.5, "fabric #a9835e"], [0.3, 0.42, `leather ${coral}`], [1.5, 0.55, "paper #c99e6a"]] as const) box(lockers, [w, 0.3, 0.32], color, [x, 1.995, 0], 0.02);
  solid(lockers);
  solid(trophies(wall.left, 4.7));

  noticeBoard(wall.right, -0.6);
  const bench = group(wall.right, [-0.6, 0, 0.27]);
  for (const z of [-0.12, 0.02, 0.16]) box(bench, [2, 0.05, 0.12], oak, [0, 0.42, z], 0.01);
  for (const s of [-1, 1]) box(bench, [0.08, 0.4, 0.36], `dull ${teal}`, [s * 0.8, 0.2, 0.02], 0.01);
  cushion(bench, [0.34, 0.42, 0.24], `fabric ${coral}`, [0.55, 0.65, 0], [5, 5, 3.4]);
  solid(bench);
  for (const [z, back, front, sides] of [[-2.9, yellow, coral, 3], [-3.8, blue, cream, 6]] as const) poster(wall.right, z, 1.9, 0.66, 0.9, back, front, sides);
  plant(things, [0.98, 0, -5], 1.05);
  solids.push({ x0: HALL.x + 0.78, x1: HALL.x + 1.18, z0: -5.2, z1: -4.8 });

  sign(wall.right, "Class", font, [0.95, 0.3], [2.9, 3.28, 0.05], ["#21484d", "#fdf4df", teal]);
  sign(wall.left, "Lounge", font, [1.2, 0.3], [-2.9, 3.28, 0.05], [plum, "#fdf4df", coral]);
  merge(things, paints.inside);
}

/** A glass-fronted shelf with the school's cups. */
function trophies(wall: T.Object3D, x: number) {
  const t = group(wall, [x, 0, 0.19]);
  box(t, [1.3, 0.7, 0.36], wood, [0, 0.35, 0], 0.01);
  box(t, [1.36, 0.05, 0.4], oak, [0, 0.72, 0], 0.01);
  box(t, [1.3, 1.2, 0.03], "#4d2c22", [0, 1.34, -0.16], 0);
  for (const s of [-1, 1]) box(t, [0.05, 1.2, 0.34], wood, [s * 0.63, 1.34, 0], 0);
  for (const y of [1.36, 1.95]) box(t, [1.3, 0.04, 0.34], oak, [0, y, 0], 0);
  for (const [at, y, size, color] of [[-0.38, 0.745, 1.2, "#dba93c"], [0, 0.745, 1.5, "#ecc566"], [0.38, 0.745, 1.05, "#d5dade"], [-0.25, 1.38, 1.1, "#c57f45"], [0.28, 1.38, 1.3, "#dba93c"]] as const) {
    const cup = group(t, [at, y, 0.02], 0, size);
    box(cup, [0.13, 0.05, 0.13], dark, [0, 0.025, 0], 0);
    const shape = [[0.04, 0.05], [0.045, 0.06], [0.014, 0.09], [0.014, 0.13], [0.03, 0.15], [0.07, 0.2], [0.085, 0.29], [0.08, 0.29], [0.06, 0.2], [0, 0.17]].map(([r, h]) => new T.Vector2(r, h));
    add(cup, new T.LatheGeometry(shape, 20), `metal ${color}`, [0, 0, 0]);
    for (const s of [-1, 1]) add(cup, new T.TorusGeometry(0.035, 0.008, 6, 14), `metal ${color}`, [s * 0.09, 0.23, 0]);
  }
  return t;
}

function noticeBoard(wall: T.Object3D, x: number) {
  box(wall, [2.5, 1.2, 0.05], oak, [x, 1.75, 0.03], 0.01);
  box(wall, [2.38, 1.08, 0.02], "carpet #c9955c", [x, 1.75, 0.056], 0);
  [[-0.95, 2, coral], [-0.55, 1.6, "#fdf4df"], [-0.1, 1.95, yellow], [0.3, 1.55, blue], [0.68, 1.98, "#fdf4df"], [0.98, 1.6, purple]].forEach(([dx, y, c], i) => {
    const note = group(wall, [x + (dx as number), y as number, 0.072]);
    note.rotation.z = ((i * 7) % 5) * 0.05 - 0.1;
    box(note, [0.3, 0.34, 0.004], `paper ${c}`, [0, 0, 0], 0);
    ball(note, 0.014, `gloss ${COLOR.coral}`, [0, 0.14, 0.012]);
  });
}
