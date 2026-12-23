// The school's floor plan in metres: x to the right, y up, z towards the street. No 3D in here,
// so walking can be tested against it.
import type { Place } from "./kit";
import type { Solid } from "./walk";

export type Area = "lounge" | "hall" | "class" | "yard"; // "yard" is anywhere outside

/** The inside of the building. The outer walls stand round it. */
export const HOUSE: Solid = { x0: -7.5, x1: 21.5, z0: -5.5, z1: 5.5 };
export const HALL = { x0: 7.5, x1: 10.5, x: 9 };
export const CLASS_X = 16;
export const TALL = 3.8;
export const OUTER = 0.24; // how thick the outer walls are
export const INNER = 0.16; // the walls on both sides of the hall, which take it from the hall

/** As far as you can walk: the fence round the yard, and the kerb. */
export const WORLD: Solid = { x0: -13, x1: 27, z0: -25.5, z1: 18.2 };
export const FENCE_Z = 16.2; // between the front lawn and the pavement

/** An opening in a wall: where its middle is along the wall, and from how low to how high. */
export type Hole = { x: number; width: number; low: number; high: number; kind: "window" | "door" | "arch" };
const pane = (x: number, width: number, low = 0.55, high = 3.35): Hole => ({ x, width, low, high, kind: "window" });
const door = (x: number, width: number, high = 3.35): Hole => ({ x, width, low: 0, high, kind: "door" });

/** Along x for the walls to the yard and the street, along z for the others. */
export const HOLES = {
  north: [pane(-2.825, 4.25), door(3.1, 1.9), pane(5.75, 2.2), door(HALL.x, 2.1)],
  south: [
    ...[-5.55, -1.85, 1.85, 5.35].map((x) => pane(x, 2.3, 0.75)),
    door(HALL.x, 2.1, 2.95),
    ...[12.65, 16, 19.35].map((x) => pane(x, 2.3, 0.95)),
  ],
  west: [pane(-3.1, 1.9)],
  east: [pane(-1.9, 2.9, 0.95), pane(1.9, 2.9, 0.95)],
  lounge: [{ x: 2.9, width: 2.6, low: 0, high: 2.95, kind: "arch" } as Hole],
  class: [door(2.9, 1.7, 2.95)],
};

/* ---------- places to be ---------- */

/** On the front path, facing the building: where visitors arrive. */
export const GATE: Place = { x: HALL.x, z: 15, turn: Math.PI, pose: "Stand" };
export const START: Place = { x: -0.6, z: 0.35, turn: 0.35, pose: "Stand" };

/** Where Michael stands. */
export const TEACHER: { lounge: Place; class: Place } = {
  lounge: { x: 5.1, z: -3.5, turn: -0.35, pose: "Stand" },
  class: { x: CLASS_X - 2.75, z: HOUSE.z0 + 0.95, turn: 0.2, pose: "Stand" },
};

export const DEN = { x: -2.6, z: -1.75 }; // the sofa corner is laid out round this point
export const TABLES = [{ x: 1.75, z: 3.5 }, { x: 4.75, z: 3.5 }];
export const DOOR_TREES = { x: 3.05, z: 0.95 }; // at both sides of the front door, from its middle and from the wall
export const TREE = { x: -4.4, z: -14.2 };
export const PICNIC = [{ x: 1.7, z: -18.4 }, { x: 5.9, z: -17.4 }];
export const SWINGS = [{ x: -11, z: -19.6 }, { x: -9.4, z: -19.6 }];

const den = (x: number, z: number, turn: number, pose: Place["pose"]): Place => ({ x: DEN.x + x, z: DEN.z + z, turn, pose });
const desk = (x: number, row: number): Place => ({ x: CLASS_X + x * 2.3, z: row ? 1.1 : -1.1, turn: Math.PI, pose: "Desk" });
const bench = (turn: number): Place => ({ x: TREE.x + Math.sin(turn) * 1.15, z: TREE.z + Math.cos(turn) * 1.15, turn, pose: "Sofa" });
/** One of the four places at a table, `across` and `out` metres from its middle. */
const at = (table: { x: number; z: number }, across: number, out: number): Place => ({
  x: table.x + across,
  z: table.z + out,
  turn: out < 0 ? 0 : Math.PI,
  pose: "Desk",
});

/** The first three of the lounge and the class are taken by FRIENDS, in the same order. */
export const SEATS: { lounge: Place[]; class: Place[]; yard: Place[] } = {
  lounge: [
    den(-0.44, -2.86, 0.1, "Sofa"), den(1.9, -0.85, -0.85, "Beanbag"), at(TABLES[0], -0.68, -0.9),
    den(0.44, -2.86, -0.1, "Sofa"), den(-1.9, -0.85, 0.85, "Beanbag"),
    at(TABLES[0], 0.68, -0.9), at(TABLES[0], -0.68, 0.9), at(TABLES[0], 0.68, 0.9),
    ...[-0.68, 0.68].flatMap((x) => [at(TABLES[1], x, -0.9), at(TABLES[1], x, 0.9)]),
  ],
  class: [desk(-1, 0), desk(1, 0), desk(-1, 1), desk(0, 1), desk(0, 0), desk(1, 1)],
  yard: [
    ...[0, Math.PI / 2, Math.PI, -Math.PI / 2].map(bench),
    ...PICNIC.flatMap((table) => [-0.48, 0.48].flatMap((x) => [at(table, x, -0.66), at(table, x, 0.66)])),
    ...SWINGS.map(({ x, z }): Place => ({ x, z, turn: 0, pose: "Sofa" })),
  ],
};

export function areaAt(x: number, z: number): Area {
  if (x < HOUSE.x0 || x > HOUSE.x1 || z < HOUSE.z0 || z > HOUSE.z1) return "yard";
  return x < HALL.x0 ? "lounge" : x < HALL.x1 ? "hall" : "class";
}

/** The walls to walk into: everything but doors and arches. */
export function wallSolids(): Solid[] {
  const { x0, x1, z0, z1 } = HOUSE;
  const pieces = (from: number, to: number, holes: Hole[]) => {
    const ways = holes.filter((h) => h.kind !== "window").flatMap((h) => [h.x - h.width / 2, h.x + h.width / 2]);
    const ends = [from, ...ways.sort((a, b) => a - b), to];
    return Array.from({ length: ends.length / 2 }, (_, i) => [ends[i * 2], ends[i * 2 + 1]]);
  };
  const along = (holes: Hole[], z: number, thick: number) =>
    pieces(x0 - OUTER, x1 + OUTER, holes).map(([a, b]) => ({ x0: a, x1: b, z0: z, z1: z + thick }));
  const across = (holes: Hole[], x: number, thick: number) =>
    pieces(z0, z1, holes).map(([a, b]) => ({ x0: x, x1: x + thick, z0: a, z1: b }));
  return [
    ...along(HOLES.north, z0 - OUTER, OUTER),
    ...along(HOLES.south, z1, OUTER),
    ...across(HOLES.west, x0 - OUTER, OUTER),
    ...across(HOLES.east, x1, OUTER),
    ...across(HOLES.lounge, HALL.x0, INNER),
    ...across(HOLES.class, HALL.x1 - INNER, INNER),
  ];
}

/** The edge of the world, so thick that nobody gets past. */
export function edges(): Solid[] {
  const { x0, x1, z0, z1 } = WORLD;
  const far = 5;
  return [
    { x0: x0 - far, x1: x0, z0: z0 - far, z1: z1 + far },
    { x0: x1, x1: x1 + far, z0: z0 - far, z1: z1 + far },
    { x0: x0 - far, x1: x1 + far, z0: z0 - far, z1: z0 },
    { x0: x0 - far, x1: x1 + far, z0: z1, z1: z1 + far },
  ];
}
