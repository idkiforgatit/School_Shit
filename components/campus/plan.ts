// The school's floor plan in metres: x to the right, y up, z towards the street. No 3D in here,
// so walking can be tested against it.
import type { Place } from "./kit";
import type { Solid } from "./walk";

export type Area = "lounge" | "hall" | "class" | "yard" | "basement"; // "yard" is anywhere outside, "basement" everything underground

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

/** The big TV over the sideboard, on the wall to the west: the middle of its picture. */
export const SCREEN = { x: HOUSE.x0 + 0.075, y: 1.27, z: -0.74, wide: 1.6, high: 0.9, turn: Math.PI / 2 };
/** The old one in the basement, which shows the same. */
export const OLD_TV = { x: 304.5, y: 0.45, z: -4.3, wide: 0.55, high: 0.31, turn: -0.72 };
/** The small sofa across the room from the big TV. */
export const SETTEE = { x: 0.12, z: -1.2, turn: -1.52, size: 1.12 };
/** Where you stand to cook, between the bar and the stove. */
export const COOK: Place = { x: 6.5, z: 0.05, turn: Math.PI / 2, pose: "Stand" };

/** Where paper planes take off: in the open grass between the yard door and the tables, seen from the door, the windows and all over the yard. What is less than 5 m from a wall goes when the camera looks through it, so no nearer. */
export const LAUNCH: Place = { x: 5.3, z: -10.95, turn: Math.PI, pose: "Stand" };
/** The ramp in front of it, by its middle: it rises to -z, from `low` to `high` over `deep` metres. Made by art/props/garden.py. */
export const RAMP = { x: LAUNCH.x, z: LAUNCH.z - 2.25, low: 0.09, high: 1.33, deep: 3.5 };

/** Rows of lockers with their backs to a wall: the middle of the row at that wall, which way the doors face, and how many. */
export const LOCKERS = {
  hall: { x: HALL.x0 + INNER, z: -1.5, turn: Math.PI / 2, count: 8 },
  class: { x: HALL.x1, z: -2.8, turn: Math.PI / 2, count: 2 },
  lounge: { x: -3.7, z: HOUSE.z1, turn: Math.PI, count: 2 },
};
export const LOCKER = { wide: 0.6, deep: 0.46 };
/** The lockers you can hide in during the hunt (hunt.ts): the spot inside, facing out. Keep a metre free in front of them. */
export const HIDES: (Place & { room: "lounge" | "hall" | "class" })[] = (["hall", "class", "lounge"] as const).flatMap((room) => {
  const { x, z, turn, count } = LOCKERS[room];
  const [out, along] = [{ x: Math.sin(turn), z: Math.cos(turn) }, { x: Math.cos(turn), z: -Math.sin(turn) }];
  return (room === "hall" ? [0, 4, 7] : [0]).map((i): (typeof HIDES)[number] => {
    const side = (i - (count - 1) / 2) * LOCKER.wide;
    return { x: x + (out.x * LOCKER.deep) / 2 + along.x * side, z: z + (out.z * LOCKER.deep) / 2 + along.z * side, turn, pose: "Stand", room };
  });
});
/** In front of the fuse box in the hall, where the hunt starts. */
export const FUSES: Place = { x: 9.75, z: 1.25, turn: Math.PI / 2, pose: "Stand" };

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

/* ---------- underground ---------- */

// The basement and the railway lie far to the side in the plan, at the same height as the school, so walking stays flat.
// Stairs take you there and back (under.ts).

/** A flight of stairs: the middle of its top step, which way you walk down (like `turn`), how wide, and how long on the floor. */
export type Flight = { x: number; z: number; turn: number; wide: number; long: number };
/** In the floor of the lounge, down to the basement. */
export const STAIRS: Flight = { x: 3.3, z: 0.6, turn: Math.PI, wide: 1.1, long: 3 };
/** On the lawn by the street, down to the old station. */
export const STREET: Flight = { x: -2.6, z: 11.6, turn: -Math.PI / 2, wide: 1.4, long: 3 };

export const BASEMENT: Solid = { x0: 300, x1: 314, z0: -5, z1: 5 };
export const LOW = 3; // how high it is, up to its beams
/** The opening in its east wall, to the platform. */
export const ARCH = { z: 0, wide: 4.6, high: 2.5 };
/** Where you stand when you have come down its stairs. */
export const FOOT: Place = { x: 302.6, z: 1.4, turn: Math.PI, pose: "Stand" };

/** In front of the secret door in the side of those stairs, facing it, and the tunnel behind it (secret.ts). */
export const HATCH: Place = { x: 303.9, z: 4.36, turn: -Math.PI / 2, pose: "Stand" };
export const SECRET: Solid = { x0: 300, x1: 303.3, z0: 60, z1: 73.5 };

/** From where the camera sees that door, past the cooler. */
export const HATCH_VIEW = Math.PI / 2 + 0.6;

/** The railway: three tracks along z, and you ride towards -z. `x` is the middle track, `y` the top of the rails; the platform is on the left. */
export const RAILS = { x: 319.5, gap: 2.2, y: -0.62 };
/** What you can walk on beside the tracks, at the basement and at the old station. */
export const PLATFORMS: { basement: Solid; street: Solid } = {
  basement: { x0: BASEMENT.x1, x1: 316.4, z0: -5, z1: 5 },
  street: { x0: BASEMENT.x1, x1: 316.4, z0: -65, z1: -55 },
};
/** Where you stand when you have come down from the street, or got out of the cart there. */
export const OLD_FOOT: Place = { x: 315.1, z: -57, turn: Math.PI, pose: "Stand" };

/** The air hockey table: its middle, the field on it, and how high that is. You play from +z, your rival from -z. */
export const HOCKEY = { x: 307.4, z: -1.2, wide: 1.1, long: 2.1, y: 0.82 };
/** Where the second of two players stands: at the other end of the table, or beside you on the platform. */
export const SECOND = {
  hockey: { x: HOCKEY.x, z: HOCKEY.z - HOCKEY.long / 2 - 0.4, turn: 0, pose: "Stand" },
  planes: { ...LAUNCH, x: LAUNCH.x + 0.9 },
} satisfies Record<string, Place>;
/** In front of the arcade machine you can play, the middle one of three. */
export const ARCADE: Place = { x: 311.4, z: -3.55, turn: Math.PI, pose: "Stand" };
/** The table made of a cable drum, for board games. */
export const DRUM = { x: 307.3, z: 2.65 };

export const SEATS: { lounge: Place[]; class: Place[]; yard: Place[]; basement: Place[] } = {
  lounge: [
    den(-0.44, -2.86, 0.1, "Sofa"), den(1.9, -0.85, -0.85, "Beanbag"), at(TABLES[0], -0.68, -0.9),
    den(0.44, -2.86, -0.1, "Sofa"), den(-1.9, -0.85, 0.85, "Beanbag"),
    at(TABLES[0], 0.68, -0.9), at(TABLES[0], -0.68, 0.9), at(TABLES[0], 0.68, 0.9),
    ...[-0.68, 0.68].flatMap((x) => [at(TABLES[1], x, -0.9), at(TABLES[1], x, 0.9)]),
    ...[-0.32, 0.32].map((x): Place => ({
      x: SETTEE.x + Math.cos(SETTEE.turn) * x + Math.sin(SETTEE.turn) * 0.11,
      z: SETTEE.z - Math.sin(SETTEE.turn) * x + Math.cos(SETTEE.turn) * 0.11,
      turn: SETTEE.turn, pose: "Sofa",
    })),
  ],
  class: [desk(-1, 0), desk(1, 0), desk(-1, 1), desk(0, 1), desk(0, 0), desk(1, 1)],
  yard: [
    ...[0, Math.PI / 2, Math.PI, -Math.PI / 2].map(bench),
    ...PICNIC.flatMap((table) => [-0.48, 0.48].flatMap((x) => [at(table, x, -0.66), at(table, x, 0.66)])),
    ...SWINGS.map(({ x, z }): Place => ({ x, z, turn: 0, pose: "Sofa" })),
  ],
  basement: [
    { x: 301.2, z: -4.44, turn: 0.1, pose: "Sofa" }, { x: 304.15, z: -1.85, turn: -1.75, pose: "Beanbag" }, { x: 300.62, z: -2.3, turn: Math.PI / 2, pose: "Sofa" },
    { x: 302.25, z: -4.44, turn: -0.1, pose: "Sofa" }, { x: 300.62, z: -3.1, turn: Math.PI / 2, pose: "Sofa" }, { x: 301.75, z: -0.95, turn: 2.35, pose: "Beanbag" },
    ...[-0.5, 0.5].map((x): Place => ({ x: DRUM.x + x, z: 4.46, turn: Math.PI, pose: "Sofa" })),
    ...[-1, 1].map((s): Place => ({ x: DRUM.x + s * 0.85, z: DRUM.z, turn: (-s * Math.PI) / 2, pose: "Desk" })),
  ],
};

/** Where you stand in class when all the desks are taken: in two rows behind them, the middle first. */
export const BACK: Place[] = [
  ...[0, -1, 1, -2, 2, -3, 3, -4, 4, 5].map((i) => [CLASS_X + i * 0.8, 2.35]),
  ...[0.4, 1.2, 2, -2.1, 2.8, -2.9, 3.6, -3.7].map((x) => [CLASS_X + x, 3.1]), // a table stands in between
].map(([x, z]) => ({ x, z, turn: Math.PI, pose: "Stand" }));

/** Where the `i`-th of `n` stands to fight the Boss exam (exam.ts), clear of what is written on it: in rows of eight round it, like a choir. */
export function examSpot(i: number, n: number): Place {
  const row = Math.floor(i / 8);
  const dx = ((i % 8) - (Math.min(8, n - row * 8) - 1) / 2 + (row % 2) / 2) * 0.55;
  const dz = 1.3 - 0.19 * dx * dx;
  const out = 1 + (row * 0.45) / Math.hypot(dx, dz);
  return { x: CLASS_X + dx * out, z: dz * out - 4.35, turn: Math.atan2(-dx, -dz), pose: "Stand" };
}

/** Whether anybody can be there, up here or underground. */
export const isInside = (x: number, z: number) =>
  [WORLD, BASEMENT, SECRET, PLATFORMS.basement, PLATFORMS.street].some((s) => x > s.x0 - 0.5 && x < s.x1 + 0.5 && z > s.z0 - 0.5 && z < s.z1 + 0.5);

export function areaAt(x: number, z: number): Area {
  if (x > 200) return "basement";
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
