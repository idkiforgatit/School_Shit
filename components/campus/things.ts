// Things you can use: the whiteboard (see board/), the piano, the laptops, the lockers, the paper planes (see duel.ts) and the fuse box (see hunt.ts). What is on screen while you do is in use-panels.tsx.
import * as T from "three";
import { BOARD, BOARD_VIEW, createBoard } from "./board/board";
import { add, COLOR, drawn, footprint, group, merge, type Place, stool, type Vec3 } from "./kit";
import { ARCADE, FUSES, HALL, HOCKEY, HOUSE, LAUNCH, PLATFORMS, SEATS, TABLES } from "./plan";
import { prop } from "./props";
import type { Stage, View } from "./stage";
import type { Solid } from "./walk";

export type Kind = "board" | "piano" | "laptop" | "lockers" | "planes" | "hunt" | "rails" | "hockey" | "arcade";
export type Thing = {
  kind: Kind;
  /** What the button on it says. */
  label: string;
  /** Where you stand or sit to use it. */
  place: Place;
  /** Where its button floats. */
  at: Vec3;
  /** What a tap has to hit: two corners. */
  hit: [Vec3, Vec3];
  view: View;
};

const PIANO = { x: HOUSE.x0, z: 1.72 };
const YAW = Math.PI / 2;

const laptopAt = (seat: Place): Thing => {
  const front = Math.cos(seat.turn); // which way you face there: along z, or back
  const z = TABLES[1].z - front * 0.4;
  return {
    kind: "laptop",
    label: "Use laptop",
    place: seat,
    at: [seat.x, 1.05, z],
    hit: [[seat.x - 0.2, 0.72, z - 0.2], [seat.x + 0.2, 1, z + 0.2]],
    view: { x: seat.x, y: 0.85, z: z + front * 0.12, width: 0.5, height: 0.4, pitch: 0.42, yaw: front > 0 ? Math.PI : 0, ease: 6 },
  };
};

export const THINGS: Thing[] = [
  {
    kind: "board",
    label: "Draw",
    place: { x: -0.42, z: -4.72, turn: 2.3, pose: "Stand" },
    at: [BOARD.x, BOARD.y, BOARD.z],
    hit: [[BOARD.x - 1.05, 0.85, HOUSE.z0], [BOARD.x + 1.05, 2.2, BOARD.z + 0.05]],
    view: BOARD_VIEW,
  },
  {
    kind: "piano",
    label: "Play piano",
    place: { x: PIANO.x + 0.9, z: PIANO.z, turn: -YAW, pose: "Desk" },
    at: [PIANO.x + 0.6, 1.15, PIANO.z],
    hit: [[PIANO.x, 0, PIANO.z - 0.75], [PIANO.x + 0.68, 1.3, PIANO.z + 0.75]],
    view: { x: PIANO.x + 0.5, y: 0.95, z: PIANO.z, width: 2.1, height: 1.5, pitch: 0.42, yaw: YAW + 0.5, ease: 6 },
  },
  {
    kind: "lockers",
    label: "Change clothes",
    place: { x: HALL.x0 + 1.15, z: -1.5, turn: YAW, pose: "Stand" }, // with your back to them, so you see yourself
    at: [HALL.x0 + 0.6, 1.5, -1.5],
    hit: [[HALL.x0, 0, -3.9], [HALL.x0 + 0.65, 1.9, 0.9]],
    view: { x: HALL.x0 + 1.15, y: 0.92, z: -1.5, width: 1.3, height: 2.1, pitch: 0.05, yaw: YAW, ease: 6 },
  },
  {
    kind: "planes",
    label: "Fly",
    place: LAUNCH,
    at: [LAUNCH.x, 1.1, LAUNCH.z - 0.8],
    hit: [[LAUNCH.x - 0.9, 0, LAUNCH.z - 1.6], [LAUNCH.x + 0.9, 1.4, LAUNCH.z - 0.5]],
    view: { x: LAUNCH.x, y: 1.5, z: LAUNCH.z, width: 3.6, height: 3.6, pitch: 0.1, yaw: 2.6, ease: 3 }, // from the front, with the school behind you
  },
  {
    kind: "hunt",
    label: "Turn off the lights",
    place: FUSES,
    at: [HALL.x1 - 0.2, 1.5, FUSES.z],
    hit: [[HALL.x1 - 0.4, 1, FUSES.z - 0.3], [HALL.x1, 2, FUSES.z + 0.3]],
    view: { x: FUSES.x, y: 1.2, z: FUSES.z, width: 2.2, height: 2.4, pitch: 0.12, yaw: -YAW + 0.7, ease: 4 },
  },
  // In the basement and at the other end of its railway
  ...Object.values(PLATFORMS).map(({ x1: edge, z0, z1 }, i): Thing => {
    const z = (z0 + z1) / 2 + 0.6;
    return {
      kind: "rails",
      label: "Take the cart",
      place: { x: edge - 0.55, z, turn: YAW, pose: "Stand" },
      at: [edge + 0.9, 1, z],
      hit: [[edge, -0.6, z - 1.2], [edge + 2.2, 1.1, z + 1.2]],
      view: { x: edge, y: 1, z, width: 4, height: 3.4, pitch: 0.2, yaw: i ? -2.3 : -0.8, ease: 4 },
    };
  }),
  {
    kind: "hockey",
    label: "Play air hockey",
    place: { x: HOCKEY.x, z: HOCKEY.z + HOCKEY.long / 2 + 0.45, turn: Math.PI, pose: "Stand" },
    at: [HOCKEY.x, 1.15, HOCKEY.z],
    hit: [[HOCKEY.x - HOCKEY.wide / 2, 0, HOCKEY.z - HOCKEY.long / 2], [HOCKEY.x + HOCKEY.wide / 2, 1, HOCKEY.z + HOCKEY.long / 2]],
    view: { x: HOCKEY.x, y: HOCKEY.y, z: HOCKEY.z + 0.08, width: 1.45, height: 2.5, pitch: 0.95, yaw: 0, ease: 5 },
  },
  {
    kind: "arcade",
    label: "Play arcade",
    place: ARCADE,
    at: [ARCADE.x, 1.5, ARCADE.z - 0.55],
    hit: [[ARCADE.x - 0.5, 0, ARCADE.z - 1.4], [ARCADE.x + 0.5, 1.9, ARCADE.z - 0.35]],
    view: { x: ARCADE.x, y: 1.3, z: ARCADE.z - 0.6, width: 0.9, height: 0.9, pitch: 0.15, yaw: 0, ease: 5 },
  },
  ...SEATS.lounge.filter((s) => s.pose === "Desk" && Math.abs(s.x + Math.cos(s.turn) * 0.68 - TABLES[1].x) < 0.1).map(laptopAt),
];

/** The piano has two octaves: notes 0 to 24, counted from middle C. */
export const NOTES = 25;
export const isBlack = (note: number) => [1, 3, 6, 8, 10].includes(note % 12);

/** Puts the things in the lounge. `walls` are the lounge sides of its walls. */
export function createThings(stage: Stage, walls: { north: T.Object3D; west: T.Object3D }, solids: Solid[], font: string) {
  const board = createBoard(stage, walls.north, font);
  const piano = createPiano(walls.west);
  solids.push(...piano.solids);

  // One picture for all laptops: the screen, and the keys below it
  const picture = drawn(512, 512, (g) => {
    const plate = (x: number, y: number, w: number, h: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(x, y, w, h, 8);
      g.fill();
    };
    const sky = g.createLinearGradient(0, 0, 0, 314);
    for (const [at, color] of [[0, "#1d3f46"], [0.6, "#6d8a7c"], [1, "#d9a45c"]] as const) sky.addColorStop(at, color);
    g.fillStyle = sky;
    g.fillRect(0, 0, 512, 314);
    for (const [y, high, color] of [[250, 34, "#3f6660"], [275, 26, "#2c4f4b"]] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, 314);
      for (let x = 0; x <= 512; x += 8) g.lineTo(x, y - Math.sin(x / 90 + y) * high);
      g.lineTo(512, 314);
      g.fill();
    }
    g.fillStyle = COLOR.cream;
    g.font = `700 54px ${font}`;
    g.fillText("Recess", 36, 86);
    g.font = `500 22px ${font}`;
    g.fillText("What do we learn today?", 38, 122);
    for (const [i, color] of ["#c8683f", "#c08f3c", "#3d7a78"].entries()) {
      plate(36 + i * 150, 158, 138, 92, COLOR.cream);
      plate(48 + i * 150, 170, 30, 30, color);
      plate(48 + i * 150, 212, 92, 8, "#a99d88");
      plate(48 + i * 150, 228, 62, 8, "#cfc4ae");
    }
    g.fillStyle = "#23262b";
    g.fillRect(0, 320, 512, 192);
    for (let row = 0; row < 5; row++) {
      let x = 6;
      for (let i = 0; x < 500; i++) {
        const wide = row === 4 && i === 3 ? 190 : i ? 32 : 32 + row * 9;
        plate(x, 326 + row * 37, Math.min(wide, 506 - x), 31, "#3c4148");
        x += wide + 5;
      }
    }
  });
  const lit = new T.MeshBasicMaterial({ map: picture, toneMapped: false });
  const keys = new T.MeshStandardMaterial({ map: picture, roughness: 0.6 });
  /** The part of the picture from `low` to `high`, 0 at its foot. */
  const part = (w: number, h: number, low: number, high: number) => {
    const plane = new T.PlaneGeometry(w, h);
    const { uv } = plane.attributes;
    for (let i = 0; i < uv.count; i++) uv.setY(i, low + uv.getY(i) * (high - low));
    return plane;
  };
  for (const { kind, at, place } of THINGS) {
    if (kind !== "laptop") continue;
    const laptop = group(stage.room, [at[0], 0.74, at[2]], place.turn);
    const lid = group(laptop, [0, 0.112, 0.145]);
    lid.rotation.x = 0.28;
    add(lid, part(0.315, 0.196, 0.387, 1), lit, [0, 0, -0.008]).rotation.y = Math.PI;
    add(laptop, part(0.29, 0.108, 0, 0.375).rotateX(-Math.PI / 2).rotateY(Math.PI), keys, [0, 0.0185, 0.032]);
  }

  return { board, press: piano.press };
}

/* ---------- the piano ---------- */

function createPiano(wall: T.Object3D) {
  const x = -PIANO.z; // along this wall, x runs the other way
  const piano = group(wall, [x, 0, 0]);
  const body = prop(piano, "lounge/piano", [0, 0, 0.35]);
  const seat = stool(wall, x, 0.9, "#5b3346");
  const solids = [footprint(body), footprint(seat)];
  merge(seat);

  const whites = Array.from({ length: NOTES }, (_, note) => note).filter((note) => !isBlack(note));
  const wide = 1.345 / whites.length;
  const keys = [false, true].map((black) => {
    const notes = black ? Array.from({ length: NOTES }, (_, note) => note).filter(isBlack) : whites;
    const mesh = new T.InstancedMesh(
      new T.BoxGeometry(black ? wide * 0.56 : wide * 0.94, black ? 0.03 : 0.025, black ? 0.15 : 0.25),
      new T.MeshStandardMaterial({ color: black ? "#1d1719" : "#efe6d2", roughness: 0.4 }),
      notes.length,
    );
    piano.add(mesh);
    return { mesh, notes };
  });
  const matrix = new T.Matrix4();
  function press(note: number, down: boolean) {
    const black = isBlack(note);
    const { mesh, notes } = keys[Number(black)];
    // A black key sits between two white ones
    const along = black ? whites.indexOf(note - 1) + 0.5 : whites.indexOf(note);
    matrix.makeRotationX(down ? 0.055 : 0).setPosition((along - (whites.length - 1) / 2) * wide, (black ? 0.748 : 0.728) - (down ? 0.008 : 0), black ? 0.45 : 0.505);
    mesh.setMatrixAt(notes.indexOf(note), matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }
  for (let note = 0; note < NOTES; note++) press(note, false);
  return { solids, press };
}
