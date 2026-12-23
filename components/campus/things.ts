// Things you can use: the whiteboard (see board/), the piano, the laptops and the lockers. What is on screen while you do is in use-panels.tsx.
import * as T from "three";
import { BOARD, BOARD_VIEW, createBoard } from "./board/board";
import { box, COLOR, drawn, footprint, group, merge, plant, type Place, stool, type Vec3 } from "./kit";
import { HALL, HOUSE, SEATS, TABLES } from "./plan";
import type { Stage, View } from "./stage";
import type { Solid } from "./walk";

export type Kind = "board" | "piano" | "laptop" | "lockers";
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

  const picture = drawn(320, 200, (g) => {
    g.fillStyle = COLOR.teal;
    g.fillRect(0, 0, 320, 200);
    g.fillStyle = COLOR.cream;
    g.fillRect(0, 176, 320, 24);
    g.font = `700 44px ${font}`;
    g.textAlign = "center";
    g.fillText("Recess", 160, 106);
  });
  const lit = new T.MeshBasicMaterial({ map: picture, toneMapped: false });
  for (const { kind, at, place } of THINGS) {
    if (kind !== "laptop") continue;
    const lid = group(group(stage.room, [at[0], 0.74, at[2]], place.turn), [0, 0.112, 0.145]);
    lid.rotation.x = 0.28;
    const screen = new T.Mesh(new T.PlaneGeometry(0.31, 0.19), lit);
    screen.position.z = -0.008;
    screen.rotation.y = Math.PI;
    lid.add(screen);
  }

  return { board, press: piano.press };
}

/* ---------- the piano ---------- */

function createPiano(wall: T.Object3D) {
  const { wood, oak, cream, dark, coral, yellow } = COLOR;
  const x = -PIANO.z; // along this wall, x runs the other way
  const piano = group(wall, [x, 0, 0]);
  box(piano, [1.5, 1.16, 0.34], wood, [0, 0.6, 0.19], 0.02);
  box(piano, [1.56, 0.05, 0.42], oak, [0, 1.2, 0.2], 0.015);
  box(piano, [1.3, 0.44, 0.02], oak, [0, 0.36, 0.365], 0.01);
  box(piano, [1.3, 0.3, 0.02], oak, [0, 0.96, 0.365], 0.01);
  box(piano, [1.5, 0.07, 0.36], wood, [0, 0.675, 0.5], 0.012);
  for (const s of [-1, 1]) {
    box(piano, [0.075, 0.12, 0.34], wood, [s * 0.7125, 0.755, 0.5], 0.015);
    box(piano, [0.07, 0.66, 0.07], wood, [s * 0.69, 0.33, 0.62], 0.012);
  }
  for (const s of [-1, 0, 1]) box(piano, [0.05, 0.02, 0.12], yellow, [s * 0.09, 0.07, 0.42], 0.006);
  box(piano, [0.52, 0.02, 0.05], oak, [0, 0.86, 0.39], 0.005);
  for (const s of [-1, 1]) box(piano, [0.22, 0.29, 0.006], "#fdf4df", [s * 0.112, 1.01, 0.395], 0).rotation.x = -0.12;
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) box(piano, [0.17, 0.006, 0.004], dark, [s * 0.112, 0.93 + i * 0.05, 0.408 - i * 0.006], 0);
  plant(piano, [-0.52, 1.22, 0.18], 0.4);
  box(piano, [0.26, 0.05, 0.19], coral, [0.5, 1.25, 0.19], 0.008).rotation.y = 0.2;
  box(piano, [0.22, 0.04, 0.17], cream, [0.5, 1.295, 0.19], 0.008).rotation.y = -0.1;
  const seat = stool(wall, x, 0.9, coral);
  const solids = [footprint(piano), footprint(seat)];
  merge(piano);
  merge(seat);

  const whites = Array.from({ length: NOTES }, (_, note) => note).filter((note) => !isBlack(note));
  const wide = 1.345 / whites.length;
  const keys = [false, true].map((black) => {
    const notes = black ? Array.from({ length: NOTES }, (_, note) => note).filter(isBlack) : whites;
    const mesh = new T.InstancedMesh(
      new T.BoxGeometry(black ? wide * 0.56 : wide * 0.94, black ? 0.03 : 0.025, black ? 0.15 : 0.25),
      new T.MeshStandardMaterial({ color: black ? "#241620" : "#fdf8ee", roughness: 0.45 }),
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
