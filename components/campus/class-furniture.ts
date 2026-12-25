// What is in the classroom and in the hall. The things themselves are the "school" props, made by art/props/school-*.py; here is where they stand.
import * as T from "three";
import { add, box, drawn, footprint, group, laptop, merge, mug, plant, seeded, type Vec3 } from "./kit";
import { CLASS_X, FUSES, HALL, HOUSE, INNER, LOCKER, LOCKERS, SEATS, TEACHER } from "./plan";
import { prop, propPaint } from "./props";
import type { Paints, Sides } from "./shell";
import { cushion, rug } from "./soft";
import type { Solid } from "./walk";
import { isHebrew } from "./questions";

const BOARD = { x: 0.6, y: 2.2, width: 4.2, height: 2.62 };

type Spot = [name: string, x: number, y: number, z: number, turn?: number, scale?: number | Vec3, tint?: string];
/** Puts props of the school down, or those of another set if the name has a slash. */
const put = (to: T.Object3D, spots: Spot[], shadow = true) =>
  spots.map(([name, x, y, z, turn, scale, tint]) => {
    const thing = prop(to, name.includes("/") ? name : `school/${name}`, [x, y, z], turn, scale, tint);
    thing.castShadow = shadow;
    return thing;
  });
/** The same on or against a wall. No shadows there: one would cost every wall another draw call. Flat things keep 6 mm off it, or the plaster shows through. */
const hang = (to: T.Object3D, spots: Spot[]) => put(to, spots.map(([name, x, y, z, ...rest]) => [name, x, y, z || 0.006, ...rest]), false);

const BAGS = ["#4c5f73", "#8c4f45", "#a5854a", "#54685c", "#6b5270", "#3f4a4d"];

/** Fills the classroom and returns how to write on the board. */
export function furnishClass(room: T.Object3D, wall: Sides, solids: Solid[], paints: Paints, font: string) {
  const things = group(room, [CLASS_X, 0, 0]);
  const solid = (...all: T.Object3D[]) => solids.push(...all.map(footprint));

  /* ---------- the board wall ---------- */
  hang(wall.back, [
    ["blackboard", BOARD.x, BOARD.y + 0.046, 0.04],
    ["clock", -2.46, 3.27, 0.03],
    ["elements", -4.3, 2.42, 0], ["pythagoras", -2.72, 2.16, 0],
    ["map", 4.17, 2.32, 0],
  ]);
  const slate = new T.MeshStandardMaterial({ roughness: 0.95 });
  add(wall.back, new T.PlaneGeometry(BOARD.width, BOARD.height), slate, [BOARD.x, BOARD.y, 0.07]).castShadow = false;
  solid(...hang(wall.back, [["sink", -4.62, 0, 0.26]]));

  /* ---------- the wall to the hall, from the yard to the street ---------- */
  hang(wall.left, [
    ["board-tools", 4.35, 1.95, 0],
    ["drawings", 0.3, 1.73, 0, 0, 1.28], ["timeline", 0.72, 2.72, 0, 0, 1.45],
    ["books-a", -1.46, 0.44, 0.21, 0, [0.88, 1, 1]], ["books-b", -0.71, 0.09, 0.21, 0, [0.88, 1, 1]], ["books-a", -1.46, 0.09, 0.21, 0, [0.88, 0.95, 1]], ["box", -0.72, 0.45, 0.2, Math.PI / 2, [0.6, 0.72, 0.98]],
    ["hooks", -4.75, 1.55, 0, 0, [0.62, 1, 1]], ["coat", -4.23, 1.62, 0.1, 0.1, 1, "#7c8062"], ["coat", -4.75, 1.62, 0.1, -0.08, 1, "#b08c45"], ["scarf", -4.95, 1.6, 0.09], ["coat", -5.24, 1.62, 0.11, 0.05, [0.95, 1.08, 1], "#7a4a4d"],
    ["bag", -4.5, 1.1, 0.12, 0.05, 1, BAGS[0]],
    ["boots", -4.15, 0, 0.2, 0.3, 1, "#a5854a"], ["shoes", -4.9, 0, 0.22, -0.2],
  ]);
  solids.push({ x0: HALL.x1, x1: HALL.x1 + 0.24, z0: 3.95, z1: 5.45 }); // the coats too, or you walk through them
  solid(...hang(wall.left, [["low-shelf", -1.09, 0, 0.2, 0, [0.88, 1, 1]], ["trays", 1.5, 0, 0.25, 0, [0.95, 1, 0.8]]]));
  plant(wall.left, [-1.62, 0.8, 0.2], 0.42);

  /* ---------- the windows ---------- */
  hang(wall.right, [
    ["flower", -4.5, 2.2, 0], ["month", -3.72, 2.05, 0],
    ...[-1.9, 1.9].flatMap((x): Spot[] => [["building/radiator", x, 0, 0.11, 0, [1.5, 1, 1]], ["blind", x - 0.72, 3.42, 0.09, 0, [0.6, x > 0 ? 0.62 : 0.86, 1]], ["blind", x + 0.72, 3.42, 0.09, 0, [0.6, x > 0 ? 1.25 : 0.7, 1]]]),
    ["skull", 3.52, 1.47, 0.45, -0.15], ["scarf", 3.52, 1.46, 0.45, -0.3], ["flasks", 4.34, 0.715, 0.27, 0.2, 1.15], ["flasks", 4.86, 1.135, 0.27, 2.9, 1.1], ["flasks", 1.15, 0.965, 0.1, 0.3, 0.8], ["microscope", 2.75, 0.965, 0.1, 0.5, 0.8],
  ]);
  plant(wall.right, [-2.8, 0.96, 0.1], 0.4);
  plant(wall.right, [-1.1, 0.96, 0.1], 0.36);
  solid(...hang(wall.right, [["cupboard", 4.6, 0, 0.26], ["skeleton", 3.52, 0, 0.42, -0.3]]));

  // Along this one x runs towards the hall
  hang(wall.front, [["blind", 3.35, 3.4, 0.09, 0, [1, 0.8, 1]]])[0].rotation.z = 0.035; // its cord is broken
  hang(wall.front, [
    ["blind", -3.35, 3.42, 0.09, 0, [1, 0.66, 1]], ["blind", 0, 3.42, 0.09, 0, [1, 1.16, 1]],
    ["planets", 1.68, 2.15, 0], ["building/radiator", 0, 0, 0.11, 0, [1.5, 1, 1]], ["building/radiator", -3.35, 0, 0.11, 0, [1.5, 1, 1]],
    ...[0.14, 0.379, 0.661, 0.942, 1.224, 1.505].map((y, i): Spot => [`books-${"abbaba"[i]}`, -1.68 + (i % 2 ? 0.02 : -0.02), y, 0.14, 0, [i % 2 ? 0.98 : 1.03, 0.93, 1]]),
    ["books-a", -1.9, 1.787, 0.14, 0, [0.45, 0.9, 1]], ["cup", -1.42, 1.787, 0.16, 0.2, 0.7, "#c9a24a"],
    ["globe", 4.2, 0.8, 0.22, 0.4, 0.8], ["box", 2.75, 0.8, 0.22, 1.5, 0.85], ["paper-stack", 3.45, 0.81, 0.2, 0.2], ["yellow-pad", 3.42, 0.825, 0.21, -0.2],
  ]);
  solid(...hang(wall.front, [["trays", 2.82, 0, 0.27], ["trays", 3.88, 0, 0.27], ["bookcase", -1.68, 0, 0.14]]));

  /* ---------- the desks ---------- */
  const books = ["#8c4f45", "#3f5f62", "#a5854a", "#54685c", "#6b5270", "#4c5f73"];
  for (const [i, { x: at, z }] of SEATS.class.entries()) {
    const x = at - CLASS_X;
    const d = group(things, [x, 0, z - 0.52], [0.02, -0.03, 0.01, 0, 0.03, -0.015][i]);
    solid(...put(d, [["desk", 0, 0, 0]]));
    if (i === 2) laptop(d, [0, 0.74, 0.02], Math.PI, "#b0594a");
    else put(d, [[i % 2 ? "open-book" : "sheet-sum", 0, 0.741, 0.03, 0.06 * (i - 2)]]);
    put(d, [
      ["exercise-book", i % 2 ? 0.46 : -0.45, 0.741, -0.03, 0.25 * (i - 2), 1, books[i]],
      ["pencil", i % 2 ? -0.3 : 0.27, 0.745, 0.05, 1.1 + i * 0.4], ["eraser", 0.24, 0.744, -0.12, i],
      ...([[["pen-cup", 0.42, 0.74, -0.14]], [["apple", -0.44, 0.74, -0.1, i, 0.95]], [["clipboard", 0.42, 0.74, -0.02, -0.3]], [["sheet-test", -0.4, 0.741, 0, 0.3]], [["sticky-notes", 0.4, 0.741, -0.08, 0.4], ["crumpled", -0.36, 0.74, -0.12]], [["pen-cup", -0.42, 0.74, -0.12]]] as Spot[][])[i],
    ]);
    const pushed = [0, 0, 0, 0.05, 0.12, 0.16][i];
    solid(...put(things, [["chair", x + pushed * 0.4, 0, z + 0.06 + pushed, Math.PI + [0.04, -0.05, 0.03, 0.09, -0.16, 0.22][i]]]));
    // Bags hang on chairs, stand by desks, or lie about
    const [bag] = put(things, [i % 2 ? ["bag", x + 0.76, 0, z - 0.42, [0.5, -0.6, 2.6][i >> 1], 1, BAGS[i]] : ["bag", x - 0.02, 0.36, z + 0.36, 0.05, 0.92, BAGS[i]]]);
    if (i % 2) solid(bag);
  }

  /* ---------- in front: Michael and his desk ---------- */
  rug(things, 1.05, "carpet #6b3f42", [TEACHER.class.x - CLASS_X, 0.014, TEACHER.class.z + 0.1]);
  rug(things, 0.92, "carpet #9b7a5c", [TEACHER.class.x - CLASS_X, 0.02, TEACHER.class.z + 0.1]);
  const desk = group(things, [4.15, 0, -4.1], Math.PI - 0.14); // its drawers face the wall, and nobody fits past its right side: Blot would not find you there
  solid(...put(desk, [["teacher-desk", 0, 0, 0], ["teacher-chair", 0.15, 0, 0.72, Math.PI + 0.35]]));
  put(desk, [
    ["banker-lamp", -0.62, 0.75, -0.18, 0.2], ["globe", 0.62, 0.75, -0.14, 2.4], ["paper-stack", 0.12, 0.75, 0.08, 0.08], ["sheet-test", 0.12, 0.758, 0.08, 0.16], ["sheet-test", -0.18, 0.75, 0.12, -0.2],
    ["pencil", -0.02, 0.765, 0.1, 0.9], ["pen-cup", -0.34, 0.75, -0.2], ...["#8c4f45", "#54685c", "#a5854a", "#3f5f62", "#8c4f45"].map((color, i): Spot => ["exercise-book", 0.36, 0.75 + i * 0.0115, -0.2, 0.2 - ((i * 2) % 3) * 0.14, 1, color]), ["apple", 0.36, 0.807, -0.2], ["clipboard", 0.5, 0.75, 0.2, -0.4],
  ]);
  mug(desk, [-0.42, 0.75, 0.1], "#54685c");
  solid(...put(things, [["tv-cart", 4.85, 0, -2.5, -1.25]]));
  const [bin] = put(things, [["bin", 2.45, 0, -5.05, 0.6]]);
  solid(bin);
  bin.removeFromParent();
  put(things, [["tv", 4.82, 1.16, -2.52, -1.25], ["crumpled", 2.1, 0, -4.75], ["crumpled", 2.62, 0, -4.62, 2, 0.8], ["paper-plane", -3.6, 0, 2.2, 2.2], ["football", 1.35, 0, 5.05, 2]]);
  solid(...put(things, [["sports-bag", -4.95, 0, -4.05, 1.2, 1, "#46606a"]]));

  /* ---------- at the back: a table for projects, and a corner to read in ---------- */
  const table = group(things, [-0.55, 0, 4.1], 0.05);
  solid(...put(table, [["desk", 0, 0, 0.29], ["desk", 0, 0, -0.29, Math.PI], ["chair", -0.25, 0, -0.78, 0.2], ["chair", 0.95, 0, 0.1, -1.4]]));
  put(table, [
    ["flasks", -0.32, 0.74, -0.05, 0.4], ["microscope", 0.32, 0.74, 0.1, -0.5], ["open-book", 0.05, 0.741, 0.3, 0.3], ["books-a", -0.42, 0.741, 0.42, 0.1, [0.3, 0.9, 0.9]], ["box", 0.3, 0.74, -0.36, 0.3, 0.6], ["sheet-sum", 0.42, 0.741, 0.42, -0.4], ["pencil", 0.1, 0.745, -0.2, 0.7], ["crumpled", -0.1, 0.74, -0.35],
  ]);
  hang(things, [["rug", 3.35, 0, 3.95, 0.12]]);
  solid(...put(things, [["armchair", 4.15, 0, 4.55, -2.5]]));
  put(things, [["books-b", 3.45, 0.02, 4.85, 2.9, [0.32, 0.9, 1]], ["open-book", 3.2, 0.02, 3.6, 2.3]]);
  solid(...put(things, [["lounge/beanbag", 2.7, 0, 4.4, 2.4, 0.85, "#a5854a"]])); // too close to the armchair to slip behind them
  cushion(things, [0.45, 0.14, 0.45], "fabric #54685c", [3.6, 0.09, 3.35], [5, 2, 5]).rotation.y = 0.5;

  merge(things, paints.inside);
  // By itself: the boss of the exam jumps into it (exam.ts)
  bin.name = "class-bin";
  bin.material = propPaint("school", paints.inside) as T.MeshBasicMaterial;
  things.add(bin);
  const setBoard = (lines: string[]) => {
    slate.map?.dispose();
    slate.map = drawn(1024, 640, (g) => write(g, lines, font));
    slate.needsUpdate = true;
  };
  setBoard(["Today:", "find x"]);
  return setBoard;
}

/** The old slate: what was wiped off a hundred times, and the lines on top, in chalk. */
function write(g: CanvasRenderingContext2D, lines: string[], font: string) {
  const random = seeded(11);
  g.fillStyle = "#35473f";
  g.fillRect(0, 0, 1024, 640);
  for (let i = 0; i < 90; i++) {
    // Wide sweeps of the sponge
    const [x, y, long] = [random() * 1024, random() * 640, 90 + random() * 260];
    g.strokeStyle = `rgba(214, 222, 210, ${0.015 + random() * 0.045})`;
    g.lineWidth = 26 + random() * 44;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + long / 2, y - 60 + random() * 70, x + long, y - 30 + random() * 60);
    g.stroke();
  }
  g.textBaseline = "middle";
  const chalk = (size: number) => (g.font = `600 ${size}px "Chalkboard SE", "Segoe Print", ${font}`);
  const plain = !lines.every((line) => line.includes("=")); // no equations: everything in the middle
  g.direction = lines.some(isHebrew) ? "rtl" : "ltr";
  if (plain) g.textAlign = "center";
  // The equals signs stand below each other
  const sizes = () => {
    if (plain) return { left: lines.map(() => 0), wide: Math.max(...lines.map((line) => g.measureText(line).width)) };
    const parts = lines.map((line) => [line.split("=")[0], line].map((part) => g.measureText(part).width));
    const left = Math.max(...parts.map(([before]) => before));
    return { left: parts.map(([before]) => left - before), wide: left + Math.max(...parts.map(([before, all]) => all - before)) };
  };
  chalk(150);
  chalk(Math.min(150, (150 * 880) / sizes().wide));
  const { left, wide } = sizes();
  lines.forEach((line, i) => {
    g.fillStyle = i === lines.length - 1 ? "#f3d488" : "#f2eee2";
    g.fillText(line, plain ? 512 : (1024 - wide) / 2 + left[i], 118 + i * 172);
  });
  // Chalk skips over the pores of the slate
  g.fillStyle = "rgba(53, 71, 63, 0.5)";
  for (let i = 0; i < 5200; i++) g.fillRect(random() * 1024, random() * 640, 1 + random() * 3, 1 + random() * 1.6);
}

const LOCKER_COLORS = { green: "#566a5f", mustard: "#a1844d", red: "#8c5248" };
const AJAR = 2; // the locker in the hall that somebody forgot to shut

/** A row of lockers against a wall of the building, where plan.ts says. */
export function lockerRow(wall: T.Object3D, { x, z, turn, count }: (typeof LOCKERS)["hall"]) {
  const lockers = group(wall, [x * Math.cos(turn) - z * Math.sin(turn), 0, LOCKER.deep / 2]);
  const hall = count === LOCKERS.hall.count;
  const at = (i: number) => (i - (count - 1) / 2) * LOCKER.wide;
  for (let i = 0; i < count; i++) {
    const color = LOCKER_COLORS[hall && i === 3 ? "mustard" : hall && i === 6 ? "red" : "green"];
    hang(lockers, [["locker", at(i), 0, -0.01, 0, [1.004, 1, 1], color]]);
    // The door of the open one is hung in `furnishHall`: nobody walks through that
    if (!hall || i !== AJAR) hang(lockers, [["locker-door", at(i), 0.13, 0.22, 0, 1, color]]);
  }
  hang(lockers, hall
    ? [["numbers-hall", 0, 0.757, 0.2175], ["sports-bag", at(0) + 0.1, 1.85, 0, 0.1, 1, "#5f3f45"], ["football", at(3), 1.85, 0.04, 1], ["box", at(4) + 0.1, 1.85, 0, 1.5, 0.95], ["box", at(5) - 0.02, 1.85, -0.02, 1.7, [0.8, 0.7, 0.85]], ["sports-bag", at(7) - 0.1, 1.85, 0, -0.15, 0.95, "#46606a"]]
    : [[wall.parent!.rotation.y === Math.PI ? "numbers-lounge" : "numbers-class", 0, 1.244, 0.2165], ["box", at(0), 1.85, 0, 1.45, 0.9], ["exercise-book", at(1), 1.85, 0.02, 0.4, 1.3, "#8c4f45"]]);
  return lockers;
}

/** Fills the hall. Its left wall is the one to the lounge. */
export function furnishHall(room: T.Object3D, wall: Sides, solids: Solid[], paints: Paints, _font: string) {
  const things = group(room, [HALL.x, 0, 0]);
  const solid = (...all: T.Object3D[]) => solids.push(...all.map(footprint));
  const wide = HALL.x1 - HALL.x0 - INNER * 2;

  // Terrazzo tiles with a dark border
  const across = 9;
  const tile = wide / across;
  const rows = Math.round((HOUSE.z1 - HOUSE.z0) / tile);
  const deep = (HOUSE.z1 - HOUSE.z0) / rows;
  for (let i = 0; i < across; i++)
    for (let k = 0; k < rows; k++) {
      const color = i % (across - 1) === 0 ? "#5c4a45" : (i + k) % 2 ? "#c6baa2" : "#99796a";
      add(things, new T.PlaneGeometry(tile - 0.004, deep - 0.004).rotateX(-Math.PI / 2), `terrazzo ${color}`, [(i - (across - 1) / 2) * tile, 0, HOUSE.z0 + (k + 0.5) * deep]);
    }
  box(things, [wide, 0.05, HOUSE.z1 - HOUSE.z0], "stone #4d4440", [0, -0.029, 0], 0);
  /* ---------- along this wall x runs from the street to the yard ---------- */
  const lockers = lockerRow(wall.left, LOCKERS.hall);
  solid(lockers, ...hang(wall.left, [["trophy-case", 4.68, 0, 0.29], ["umbrella-stand", -4.65, 0, 0.18, 0.4], ["fire-extinguisher", -1.24, 0, 0.24, Math.PI / 2, 0.9]]));
  const open = (AJAR - (LOCKERS.hall.count - 1) / 2) * LOCKER.wide;
  hang(lockers, [["locker-things", open, 1.432, 0], ["coat", open, 1.42, -0.05, 0, [0.95, 0.95, 0.9], "#37506b"], ["shoes", open, 0.112, 0.02, 0.1]]);
  const door = group(lockers, [open - 0.274, 0.13, 0.217], -0.45);
  solid(...hang(door, [["locker-door", 0.274, 0, 0.003, 0, 1, LOCKER_COLORS.green]]));
  hang(door, [["locker-photos", 0.258, 0.706, -0.021]]);
  // What the school won, most of it long ago
  const [gold, silver, bronze] = ["#c9a24a", "#c4c8c8", "#a06a3c"];
  hang(wall.left, [
    ...([[-0.47, 0.74, 1.05, silver], [-0.24, 0.74, 0.8, gold], [0.02, 0.74, 1.22, gold], [0.42, 0.74, 0.95, bronze], [-0.36, 1.21, 1, gold], [0.46, 1.21, 1.1, silver], [-0.42, 1.63, 0.95, silver]] as const)
      .flatMap(([x, y, size, color], i): Spot[] => [["cup", 4.68 + x, y, 0.24, 0.1 - x * 0.3, size, color], ...(i % 3 === 2 ? [["cup-lid", 4.68 + x, y + 0.268 * size, 0.24, 0, size, color] as Spot] : [])]),
    ["fire-action", -1.24, 1.62, 0], ["fire-alarm", -1.24, 1.98, 0], ["sign-lounge", -2.9, 3.3, 0],
    ["award", -4.75, 1.75, 0], ["award", -5.1, 2.1, 0, 0, 0.8], ["month", -4.62, 2.2, 0],
  ]);

  /* ---------- and along this one from the yard to the street ---------- */
  hang(wall.right, [
    ["hooks", -4.35, 1.6, 0], ["coat", -5.23, 1.67, 0.1, 0.03, 1, "#4c5f73"], ["coat", -4.83, 1.67, 0.11, -0.03, 1, "#a5854a"], ["coat", -4.35, 1.67, 0.1, 0.06, [1, 1.12, 1], "#5b4038"], ["bag", -4.07, 1.14, 0.12, 0.1, 1, BAGS[1]], ["scarf", -3.79, 1.65, 0.09, 0.1], ["coat", -3.51, 1.67, 0.1, 0.08, 0.96, "#6f3f42"],
    ["boots", -5.05, 0, 0.2, 0.2, 1, "#54685c"], ["boots", -4.6, 0, 0.19, -0.15, 0.95, "#a5854a"], ["shoes", -4.12, 0, 0.2, 0.3], ["boots", -3.62, 0, 0.21, 0.1, 0.9, "#6f3f42"],
    ["fountain", -2.65, 0.89, 0.066],
    ["noticeboard", -0.6, 1.78, 0],
    ["bag", -1.25, 0.445, 0.2, 0.3, 1, BAGS[2]], ["exercise-book", -0.82, 0.445, 0.2, 0.5, 1.2, "#3f5f62"], ["football", -0.15, 0.15, 0.2, 0.5, 0.9], ["shoes", -0.75, 0.155, 0.2, 0.1], ["boots", -1.25, 0.155, 0.2, -0.2, 0.75, "#4c5f73"], ["bag", 0.1, 0.445, 0.2, -0.5, 0.95, BAGS[4]],
    ["fuse-box", FUSES.z, 2.47, 0],
    ["sign-class", 2.9, 3.3, 0],
    ["lost-sign", 4.72, 1.32, 0], ["scarf", 4.86, 0.5, 0.33, 1.2, [1, 0.5, 1]], ["cell", 4.7, 2.15, 0],
  ]);
  solid(...hang(wall.right, [["cloak-bench", -0.6, 0, 0.2], ["box", 4.72, 0, 0.27, Math.PI / 2, 1.2]]), ...put(things, [["wet-floor", 0.88, 0, -2.75, -1.2]], false));
  solids.push({ x0: HALL.x1 - INNER - 0.24, x1: HALL.x1 - INNER, z0: -5.4, z1: -3.3 }); // the coats
  for (const [side, x] of [[wall.back, HALL.x], [wall.front, -HALL.x]] as const) hang(side, [["sign-exit", x, 2.53, -0.05]]);

  for (const [z, w, d] of [[4.85, 1.7, 0.95], [-4.95, 1.5, 0.75]] as const) {
    box(things, [w, 0.02, d], "rubber #3a3735", [0, 0.006, z], 0.004);
    box(things, [w - 0.12, 0.02, d - 0.12], "carpet #5f5348", [0, 0.01, z], 0);
  }
  merge(things, paints.inside);
}
