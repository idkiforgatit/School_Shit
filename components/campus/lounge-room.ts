// The lounge in 3D: furniture, friends and Ada, plus where "you" sit.
import * as T from "three";
import {
  add,
  ball,
  books,
  box,
  buildPerson,
  buildTeacher,
  createStage,
  drawn,
  glow,
  group,
  loadPerson,
  merge,
  planks,
  plant,
  type Pose,
  rod,
  seeded,
  stringLights,
} from "./kit";
import { FRIENDS, type Look, OUTFITS } from "./people";

type Place = { x: number; z: number; turn: number; pose: Pose };

const SEATS = {
  "Sofa, left": { x: -0.44, z: -2.86, turn: 0.1, pose: "Sofa" },
  "Sofa, right": { x: 0.44, z: -2.86, turn: -0.1, pose: "Sofa" },
  "Left beanbag": { x: -1.62, z: -1.5, turn: 0.75, pose: "Beanbag" },
  "Right beanbag": { x: 1.62, z: -1.5, turn: -0.75, pose: "Beanbag" },
  "Desk, left": { x: -0.72, z: 1.72, turn: 0, pose: "Desk" },
  "Desk, right": { x: 0.72, z: 1.72, turn: 0, pose: "Desk" },
} satisfies Record<string, Place>;
export type Seat = keyof typeof SEATS;

const FRIEND_SEATS: Seat[] = ["Sofa, left", "Right beanbag", "Desk, left"]; // same order as FRIENDS
const SEAT_HEIGHT: Record<Pose, number> = { Stand: 0, Sofa: 0.55, Beanbag: 0.42, Desk: 0.6 };
const ADA = { x: 1.5, z: 0.72, turn: -0.3 };
const HOP_SECONDS = 0.7;
const WAVE_SECONDS = 1.8;

// The room, in metres: the floor goes from the back wall to the open front
const HALF = 2.5;
const BACK = -3.7;
const FRONT = 3.15;
const TALL = 2.75;
const DOOR_X = 1.78;

export async function loadLounge() {
  const model = await loadPerson();

  /** People are numbered: 0 is you, then FRIENDS in order, then Ada. You start at "Sofa, right". */
  return function createLoungeRoom(host: HTMLElement) {
    const stage = createStage(host, {
      background: "#4a2536",
      fitWidth: 5.05,
      fitHeight: 8.3, // on wide screens, leaves space for the dock
      target: [0, 0.45, -0.25],
      pitch: 0.7,
      maxYaw: 0.6,
    });
    const { room, calm } = stage;
    const cat = furnish(room, getComputedStyle(host).fontFamily);

    const looks = [OUTFITS[0], ...FRIENDS.map((f) => f.look)];
    const places: Place[] = [SEATS["Sofa, right"], ...FRIEND_SEATS.map((s) => SEATS[s])];
    const people = looks.map((look, i) => buildPerson(model, look, calm, i));
    for (const [i, p] of people.entries()) {
      p.pose(places[i].pose);
      p.group.position.set(places[i].x, 0, places[i].z);
      p.group.rotation.y = places[i].turn;
      room.add(p.group);
    }
    const ada = buildTeacher(calm);
    ada.group.position.set(ADA.x, 0, ADA.z);
    ada.group.rotation.y = ADA.turn;
    room.add(ada.group);

    let now = 0;
    let from = places[0];
    let to = places[0];
    let hopAt = -9;
    let waveAt = -9;
    let afterMove = () => {};
    const v = new T.Vector3();

    stage.onFrame = (seconds) => {
      now = seconds;
      const k = calm ? 1 : Math.min(1, (now - hopAt) / HOP_SECONDS);
      const ease = 1 - (1 - k) ** 3;
      const mix = (a: number, b: number) => a + (b - a) * ease;
      const you = people[0].group;
      you.position.set(mix(from.x, to.x), Math.sin(k * Math.PI) * 0.7, mix(from.z, to.z));
      you.rotation.y = mix(from.turn, to.turn);
      people.forEach((p, i) => p.tick(now, i === 0 && now - waveAt < WAVE_SECONDS));
      ada.tick(now);
      if (!calm) cat.scale.y = 1 + Math.sin(now * 1.8) * 0.03;
      afterMove();
    };

    return {
      dispose: stage.dispose,
      setLook: (look: Look) => people[0].dress(look),
      sit(seat: Seat) {
        from = to;
        to = SEATS[seat];
        hopAt = now;
        people[0].pose(to.pose, HOP_SECONDS * 0.7);
      },
      wave() {
        waveAt = now;
      },
      /** Called every frame once everyone has moved: the time to place labels. */
      onFrame(callback: () => void) {
        afterMove = callback;
      },
      // Where labels go, in CSS pixels on the host
      head(person: number) {
        if (person === people.length) return stage.project(ADA.x, 1.55, ADA.z);
        room.worldToLocal(people[person].head.getWorldPosition(v));
        return stage.project(v.x, v.y + 0.4, v.z);
      },
      seat(seat: Seat) {
        const { x, z, pose } = SEATS[seat];
        return stage.project(x, SEAT_HEIGHT[pose], z);
      },
      door: () => stage.project(DOOR_X, 1.02, BACK),
    };
  };
}

/** Fills the room and returns the cat, which breathes. */
function furnish(room: T.Group, font: string) {
  const random = seeded(41);
  const things = group(room, [0, 0, 0]); // everything here that has a plain colour becomes one mesh
  const wall = "#b0616f";
  const plum = "#6b3346";
  const cream = "#f3e6d0";
  const teal = "#2f7f86";
  const coral = "#e2654f";
  const yellow = "#efb13c";
  const wood = "#8a5433";
  const oak = "#b0703f";
  const dark = "#3a1d2c";

  planks(things, HALF * 2, FRONT - BACK, (FRONT + BACK) / 2);

  // Walls. The side ones have no outside, so they vanish when the room turns past them
  box(things, [HALF * 2 + 0.2, TALL, 0.16], wall, [0, TALL / 2 - 0.05, BACK - 0.08], 0);
  box(things, [HALF * 2, 0.86, 0.03], plum, [0, 0.43, BACK + 0.01], 0);
  box(things, [HALF * 2, 0.05, 0.06], cream, [0, 0.88, BACK + 0.02], 0);
  box(things, [HALF * 2 + 0.24, 0.08, 0.22], cream, [0, TALL - 0.03, BACK - 0.08], 0);
  for (const s of [-1, 1]) {
    for (const [color, off, outline] of [
      [wall, 0, [[0, 0], [7, 0], [7, 0.3], [3.4, TALL], [0, TALL]]],
      [plum, 0.012, [[0, 0], [7, 0], [7, 0.3], [6.24, 0.86], [0, 0.86]]],
      [cream, 0.02, [[0, 0.86], [6.24, 0.86], [6.18, 0.91], [0, 0.91]]],
    ] as const) {
      const shape = new T.Shape(outline.map(([z, y]) => new T.Vector2(s * z, y)));
      const side = add(things, new T.ShapeGeometry(shape), color, [s * (HALF - off), 0, BACK]);
      side.rotation.y = s * -Math.PI / 2;
      side.castShadow = false;
    }
  }

  // Window: a low sun behind hills and a town
  const view = drawn(640, 420, (g) => {
    ["#5b3f86", "#87508f", "#b9608f", "#de7584", "#f29478", "#f9b87d"].forEach((color, i) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, i * 62 + (i % 2 ? 0 : 22));
      g.lineTo(320, i * 62 - (i % 2 ? 26 : 0));
      g.lineTo(640, i * 62 + (i % 2 ? 14 : -8));
      g.lineTo(640, 420);
      g.lineTo(0, 420);
      g.fill();
    });
    g.fillStyle = "#ffe9b0";
    g.beginPath();
    for (let i = 0; i < 10; i++) g.lineTo(430 + Math.cos(i * 0.628) * 52, 232 + Math.sin(i * 0.628) * 52);
    g.fill();
    const hill = (color: string, points: number[]) => {
      g.fillStyle = color;
      g.beginPath();
      points.forEach((y, i) => g.lineTo((i * 640) / (points.length - 1), y));
      g.lineTo(640, 420);
      g.lineTo(0, 420);
      g.fill();
    };
    hill("#8d5590", [300, 230, 285, 210, 290, 260, 305, 240]);
    hill("#6a4583", [340, 310, 330, 270, 320, 335, 290, 325]);
    for (let x = 0; x < 640; x += 54) {
      const h = 40 + random() * 95;
      g.fillStyle = random() > 0.5 ? "#3d2c5e" : "#342452";
      g.fillRect(x, 420 - h, 50, h);
      g.fillStyle = "#ffd98a";
      for (let y = 432 - h; y < 410; y += 20)
        for (let i = 8; i < 42; i += 14) if (random() > 0.5) g.fillRect(x + i, y, 7, 9);
    }
  });
  const glass = new T.MeshBasicMaterial({ map: view, toneMapped: false });
  add(room, new T.PlaneGeometry(1.9, 1.25), glass, [0, 1.78, BACK + 0.02]).castShadow = false;
  for (const [w, h, x, y] of [
    [2.1, 0.09, 0, 2.42],
    [2.22, 0.09, 0, 1.13],
    [0.09, 1.3, -0.98, 1.78],
    [0.09, 1.3, 0.98, 1.78],
    [0.05, 1.25, 0, 1.78],
    [1.9, 0.05, 0, 1.92],
  ])
    box(things, [w, h, 0.12], cream, [x, y, BACK + 0.05], 0.012);
  rod(things, 0.02, 2.75, dark, [0, 2.54, BACK + 0.14], 0.02, 6).rotation.z = Math.PI / 2;
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      rod(things, 0.075, 1.72, i % 2 ? teal : "#38929a", [s * (1.03 + i * 0.085), 1.68, BACK + 0.13], 0.05, 5);

  stringLights(
    things,
    Array.from({ length: 17 }, (_, i) => new T.Vector3(-2.4 + i * 0.3, 2.64 - 0.13 * Math.sin(((i % 4) / 4) * Math.PI), BACK + 0.1)),
  );

  // Shelf with books, a globe and a trailing plant
  const shelf = group(things, [-1.93, 0, BACK + 0.17]);
  for (const s of [-1, 1]) box(shelf, [0.05, 1.96, 0.3], wood, [s * 0.5, 0.98, 0], 0.01);
  box(shelf, [1, 1.96, 0.03], "#4d2c22", [0, 0.98, -0.14], 0);
  for (let i = 0; i < 5; i++) box(shelf, [0.98, 0.045, 0.3], oak, [0, 0.05 + i * 0.47, 0], 0.01);
  books(group(shelf, [-0.46, 0.07, 0.01]), 0.92, 0.36, random);
  books(group(shelf, [-0.46, 0.54, 0.01]), 0.5, 0.36, random);
  books(group(shelf, [-0.1, 1.01, 0.01]), 0.56, 0.36, random);
  books(group(shelf, [-0.46, 1.48, 0.01]), 0.62, 0.34, random);
  ball(shelf, 0.12, "#4c8fd0", [0.27, 0.72, 0.02]);
  ball(shelf, 0.085, "#58a85f", [0.23, 0.75, 0.07], [1, 0.8, 1], 0);
  rod(shelf, 0.07, 0.05, wood, [0.27, 0.585, 0.02]);
  box(shelf, [0.2, 0.26, 0.03], yellow, [-0.3, 1.16, 0], 0.01).rotation.x = -0.12;
  box(shelf, [0.15, 0.2, 0.032], "#38929a", [-0.3, 1.16, 0.003], 0).rotation.x = -0.12;
  ball(shelf, 0.075, coral, [0.34, 1.55, 0.02], [1, 1, 1], 0);
  plant(shelf, [0.12, 1.95, 0], 0.5);

  // Class door
  box(things, [1.02, 2.14, 0.08], cream, [DOOR_X, 1.05, BACK + 0.02], 0.015);
  box(things, [0.84, 2.02, 0.1], "#c44f3d", [DOOR_X, 1, BACK + 0.04], 0.015);
  box(room, [0.52, 0.62, 0.03], glow("#ffd98a", 0.9), [DOOR_X, 1.45, BACK + 0.09], 0.01).castShadow = false;
  box(things, [0.03, 0.62, 0.04], "#c44f3d", [DOOR_X, 1.45, BACK + 0.095], 0);
  box(things, [0.52, 0.03, 0.04], "#c44f3d", [DOOR_X, 1.45, BACK + 0.095], 0);
  box(things, [0.58, 0.5, 0.03], "#a93f30", [DOOR_X, 0.55, BACK + 0.09], 0.01);
  ball(things, 0.04, "#ffd98a", [DOOR_X - 0.33, 1, BACK + 0.13], [1, 1, 1], 0);
  const sign = drawn(320, 110, (g) => {
    g.fillStyle = "#21484d";
    g.fillRect(0, 0, 320, 110);
    g.fillStyle = "#fdf4df";
    g.font = `600 76px ${font}`;
    g.textAlign = "center";
    g.fillText("Class", 160, 81);
  });
  box(things, [0.94, 0.33, 0.06], "#21484d", [DOOR_X, 2.34, BACK + 0.06], 0.015);
  add(room, new T.PlaneGeometry(0.88, 0.3), new T.MeshBasicMaterial({ map: sign }), [DOOR_X, 2.34, BACK + 0.1]);

  // Rug, eight-sided like everything else
  for (const [radius, y, color] of [[1.72, 0.008, cream], [1.62, 0.014, teal], [1.3, 0.02, "#3c8f95"], [0.72, 0.026, "#4ba0a3"]] as const) {
    const ring = rod(things, radius, 0.02, color, [0, y, -1.75], radius, 10);
    ring.scale.z = 0.86;
    ring.castShadow = false;
  }

  // Sofa
  const sofa = group(things, [0, 0, -2.95]);
  for (const x of [-0.95, 0.95]) for (const z of [-0.3, 0.32]) rod(sofa, 0.03, 0.12, wood, [x, 0.06, z], 0.04, 6);
  box(sofa, [2.2, 0.2, 0.86], "#d8962f", [0, 0.21, 0], 0.03);
  box(sofa, [2.2, 0.62, 0.22], "#d8962f", [0, 0.55, -0.42], 0.07).rotation.x = -0.14;
  for (const s of [-1, 1]) {
    box(sofa, [0.22, 0.5, 0.9], "#e2a23a", [s * 1.08, 0.36, 0], 0.07);
    box(sofa, [0.95, 0.15, 0.72], "#efb850", [s * 0.485, 0.375, 0.07], 0.05);
    box(sofa, [0.93, 0.42, 0.14], "#efb850", [s * 0.485, 0.66, -0.3], 0.06).rotation.x = -0.2;
  }
  box(sofa, [0.34, 0.34, 0.12], coral, [-0.84, 0.6, -0.12], 0.05).rotation.set(-0.35, 0.45, 0.25);
  box(sofa, [0.3, 0.3, 0.12], "#7a62b8", [0.86, 0.58, -0.12], 0.05).rotation.set(-0.3, -0.5, -0.3);
  // a blanket over the arm
  box(sofa, [0.25, 0.03, 0.46], cream, [1.08, 0.625, 0.08], 0.012);
  box(sofa, [0.03, 0.34, 0.46], cream, [1.205, 0.46, 0.08], 0.012);
  box(sofa, [0.032, 0.05, 0.46], coral, [1.207, 0.36, 0.08], 0);

  for (const [seat, color] of [["Left beanbag", coral], ["Right beanbag", "#7a62b8"]] as const) {
    const { x, z, turn } = SEATS[seat];
    add(group(things, [x, 0, z], turn), beanbag(), color, [0, 0, 0]);
  }

  // Low table with pizza, mugs and a book
  const table = group(things, [0, 0, -1.62]);
  rod(table, 0.5, 0.06, oak, [0, 0.37, 0], 0.52, 10);
  for (const a of [0.8, 2.4, 3.9, 5.5])
    rod(table, 0.025, 0.36, wood, [Math.cos(a) * 0.36, 0.17, Math.sin(a) * 0.36], 0.035, 6);
  const pizza = group(table, [-0.12, 0.4, 0.1], 0.3);
  box(pizza, [0.4, 0.03, 0.4], cream, [0, 0.015, 0], 0.006);
  box(pizza, [0.4, 0.4, 0.02], cream, [0, 0.2, -0.26], 0.006).rotation.x = -0.35;
  const slices = (radius: number, y: number, color: string) =>
    add(pizza, new T.CylinderGeometry(radius, radius, 0.02, 7, 1, false, 0.5, Math.PI * 1.74), color, [0, y, 0]);
  slices(0.175, 0.04, "#c98540");
  slices(0.15, 0.046, "#f6c95c");
  for (let i = 0; i < 6; i++) rod(pizza, 0.022, 0.01, "#c03f33", [Math.sin(i + 0.75) * 0.095, 0.058, Math.cos(i + 0.75) * 0.095], 0.022, 6);
  for (const [x, z, color] of [[0.24, 0.24, coral], [0.33, -0.12, "#4c8fd0"], [-0.36, -0.2, yellow]] as const) mug(table, [x, 0.4, z], color);

  // Lamp next to the sofa
  const lamp = group(things, [-1.38, 0, -3.2]);
  rod(lamp, 0.15, 0.04, dark, [0, 0.02, 0]);
  rod(lamp, 0.014, 1.5, dark, [0, 0.77, 0], 0.014, 6);
  rod(lamp, 0.2, 0.26, glow("#ffd590", 1), [0, 1.58, 0], 0.12).castShadow = false;

  // Record player on a cabinet by the left wall
  const cabinet = group(things, [-2.24, 0, 0.1], Math.PI / 2);
  for (const x of [-0.5, 0.5]) for (const z of [-0.12, 0.12]) rod(cabinet, 0.02, 0.14, dark, [x, 0.07, z], 0.03, 6);
  box(cabinet, [1.2, 0.42, 0.42], wood, [0, 0.35, 0], 0.015);
  for (const x of [-0.29, 0.29]) {
    box(cabinet, [0.54, 0.34, 0.02], oak, [x, 0.35, 0.21], 0.008);
    ball(cabinet, 0.018, yellow, [x - Math.sign(x) * 0.2, 0.35, 0.23], [1, 1, 1], 0);
  }
  box(cabinet, [0.44, 0.09, 0.34], teal, [0.24, 0.605, 0], 0.015);
  rod(cabinet, 0.14, 0.012, "#221820", [0.2, 0.657, 0], 0.14, 12);
  rod(cabinet, 0.045, 0.014, coral, [0.2, 0.659, 0]);
  box(cabinet, [0.012, 0.012, 0.17], cream, [0.39, 0.675, 0.01], 0).rotation.y = -0.35;
  for (const [i, color] of [yellow, "#6a55a8", coral, "#4c8fd0", cream].entries())
    box(cabinet, [0.025, 0.26, 0.26], color, [-0.46 + i * 0.035, 0.69, 0], 0).rotation.z = -0.14;
  mug(cabinet, [-0.1, 0.56, 0.08], coral);

  // Posters above the cabinet, flat so they vanish together with the wall
  for (const [z, y, w, h, back, front] of [[-0.35, 1.62, 0.5, 0.68, yellow, coral], [0.35, 1.48, 0.42, 0.42, teal, cream]] as const) {
    const poster = group(things, [-HALF + 0.03, y, z], Math.PI / 2);
    add(poster, new T.PlaneGeometry(w + 0.05, h + 0.05), dark, [0, 0, 0]);
    add(poster, new T.PlaneGeometry(w, h), back, [0, 0, 0.006]);
    add(poster, new T.CircleGeometry(w * 0.3, 6), front, [0, h * 0.08, 0.012]);
  }

  // Ada's corner: an easel with a sum on it, and a stack of books
  const easel = group(things, [2.02, 0, 0.12], -0.55);
  for (const s of [-1, 1]) rod(easel, 0.018, 1.5, wood, [s * 0.3, 0.74, 0], 0.018, 6).rotation.z = s * 0.1;
  rod(easel, 0.018, 1.5, wood, [0, 0.72, -0.24], 0.018, 6).rotation.x = 0.32;
  box(easel, [0.86, 0.62, 0.04], cream, [0, 1.12, 0.03], 0.012);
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
  box(things, [0.3, 0.06, 0.22], "#6a55a8", [2.14, 0.03, 0.95], 0.008);
  box(things, [0.28, 0.05, 0.2], yellow, [2.15, 0.085, 0.96], 0.008).rotation.y = 0.3;
  box(things, [0.24, 0.05, 0.18], coral, [2.13, 0.135, 0.95], 0.008).rotation.y = -0.2;

  // Desk with stools, laptops, paper, pencils and books
  const desk = group(things, [0, 0, 2.3]);
  box(desk, [2.7, 0.055, 0.7], oak, [0, 0.712, 0], 0.012);
  for (const s of [-1, 1]) {
    box(desk, [0.42, 0.6, 0.58], wood, [s * 1.1, 0.385, 0], 0.012);
    for (const y of [0.22, 0.4, 0.58]) {
      box(desk, [0.36, 0.15, 0.02], oak, [s * 1.1, y, 0.295], 0.006);
      ball(desk, 0.016, yellow, [s * 1.1, y, 0.315], [1, 1, 1], 0);
    }
    box(desk, [0.46, 0.08, 0.6], dark, [s * 1.1, 0.04, 0], 0);
    const stool = group(things, [s * 0.72, 0, 1.68]);
    rod(stool, 0.19, 0.07, s < 0 ? coral : teal, [0, 0.43, 0], 0.18);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      rod(stool, 0.016, 0.42, wood, [Math.cos(a) * 0.14, 0.2, Math.sin(a) * 0.14], 0.022, 6);
    }
  }
  const laptop = group(desk, [-0.72, 0.74, -0.05]);
  box(laptop, [0.34, 0.016, 0.22], "#aeb7c0", [0, 0.008, 0], 0.004);
  const lid = box(laptop, [0.34, 0.22, 0.012], "#cfd6dd", [0, 0.112, 0.145], 0.004);
  lid.rotation.x = 0.28;
  rod(laptop, 0.028, 0.006, coral, [0, 0.12, 0.154], 0.028, 6).rotation.x = Math.PI / 2 + 0.28;
  box(desk, [0.21, 0.006, 0.29], "#fdf4df", [0.62, 0.743, -0.02], 0).rotation.y = 0.12;
  box(desk, [0.21, 0.006, 0.29], "#ffffff", [0.8, 0.746, 0], 0).rotation.y = -0.18;
  rod(desk, 0.045, 0.11, coral, [0.06, 0.795, 0.12], 0.05);
  for (const [i, color] of [yellow, "#4c8fd0", "#58a85f"].entries())
    rod(desk, 0.007, 0.19, color, [0.045 + i * 0.016, 0.86, 0.12], 0.007, 5).rotation.z = 0.2 - i * 0.2;
  box(desk, [0.27, 0.045, 0.19], "#6a55a8", [1.12, 0.765, 0.05], 0.008);
  box(desk, [0.25, 0.045, 0.18], yellow, [1.11, 0.81, 0.05], 0.008).rotation.y = 0.3;
  mug(desk, [0.36, 0.74, 0.12], "#4c8fd0");
  const deskLamp = group(desk, [-0.2, 0.74, 0.12]);
  rod(deskLamp, 0.07, 0.02, dark, [0, 0.01, 0]);
  rod(deskLamp, 0.01, 0.3, dark, [0.03, 0.15, 0], 0.01, 5).rotation.z = -0.2;
  rod(deskLamp, 0.08, 0.1, yellow, [0.03, 0.32, 0], 0.035).rotation.z = 0.35;

  // Backpack against the desk
  const bag = group(things, [-1.62, 0, 2.2], 0.5);
  box(bag, [0.32, 0.42, 0.2], teal, [0, 0.21, 0], 0.07).rotation.x = -0.12;
  box(bag, [0.24, 0.18, 0.08], "#38929a", [0, 0.14, 0.12], 0.03).rotation.x = -0.12;

  plant(things, [2.18, 0, -2.85], 1.05);
  plant(things, [-2.1, 0, 1.25], 1.15);
  plant(things, [2.12, 0, 2.55], 0.9);

  const cat = group(room, [-0.35, 0, -0.02], 0.5);
  sleepingCat(cat);

  const lampLight = new T.PointLight("#ffb35c", 5, 6);
  lampLight.position.set(-1.38, 1.6, -2.9);
  const doorLight = new T.PointLight("#ffcf7a", 1.6, 3);
  doorLight.position.set(DOOR_X, 1.5, -3.2);
  room.add(lampLight, doorLight);

  merge(things);
  merge(cat);
  return cat;
}

function mug(to: T.Object3D, [x, y, z]: [number, number, number], color: string) {
  rod(to, 0.036, 0.085, color, [x, y + 0.043, z], 0.04);
  rod(to, 0.032, 0.004, "#4d2c22", [x, y + 0.086, z]);
  add(to, new T.TorusGeometry(0.024, 0.008, 4, 6), color, [x + 0.045, y + 0.045, z]);
}

/** A beanbag shaped for the "Beanbag" pose: a dip to sit in and a high back at -z. */
function beanbag() {
  const geometry = new T.IcosahedronGeometry(1, 3);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
    const z = pz * 0.52 - 0.14;
    const top = 0.25 + Math.max(0, -0.2 - z) * 1.35 + Math.max(0, Math.abs(px) - 0.45) * 0.22;
    position.setXYZ(i, px * 0.5, top * (py > 0 ? 0.42 + 0.58 * py : 0.42 * (1 + py)), z);
  }
  return geometry;
}

function sleepingCat(cat: T.Object3D) {
  const fur = "#f3ead8";
  const patch = "#d9934f";
  rod(cat, 0.34, 0.07, "#7a62b8", [0, 0.035, 0], 0.3);
  rod(cat, 0.25, 0.02, "#9a84d0", [0, 0.07, 0], 0.25);
  ball(cat, 0.17, fur, [0, 0.14, 0], [1.2, 0.62, 0.95]);
  ball(cat, 0.1, patch, [-0.07, 0.19, -0.03], [1.1, 0.6, 1]);
  ball(cat, 0.085, fur, [0.15, 0.15, 0.1], [1.05, 0.9, 1]);
  for (const s of [-1, 1]) rod(cat, 0.028, 0.05, patch, [0.15 + s * 0.045, 0.235, 0.09], 0.002, 4);
  for (let i = 0; i < 7; i++) {
    const a = 2.9 - i * 0.32;
    ball(cat, 0.036, i > 4 ? patch : fur, [Math.cos(a) * 0.21, 0.1, Math.sin(a) * 0.18], [1, 1, 1], 0);
  }
}
