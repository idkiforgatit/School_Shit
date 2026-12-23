// The lounge in 3D: furniture, friends and Ada, plus where "you" sit.
import * as T from "three";
import { add, ball, box, buildStudent, buildTeacher, createStage, disposeTree, drawn, glow, matte, rod, seeded, woodFloor } from "./kit";
import { FRIENDS, type Look, OUTFITS } from "./people";

type Place = [x: number, y: number, z: number, turn: number];

const SEATS = {
  "Sofa, left": [-0.7, 0.62, -2.35, 0],
  "Sofa, right": [0.7, 0.62, -2.35, 0],
  "Left beanbag": [-2.55, 0.5, -0.34, 0.5],
  "Right beanbag": [2.55, 0.5, -0.34, -0.5],
  "Desk, left": [-1.1, 0.7, 2.36, 0],
  "Desk, right": [1.1, 0.7, 2.36, 0],
} satisfies Record<string, Place>;
export type Seat = keyof typeof SEATS;

const FRIEND_SEATS: Seat[] = ["Sofa, left", "Right beanbag", "Desk, left"]; // same order as FRIENDS
const ADA: Place = [2.8, 0, -2.86, -0.25];
const DOOR_X = 2.95;
const HOP_SECONDS = 0.7;
const WAVE_SECONDS = 1.8;

/** People are numbered: 0 is you, then FRIENDS in order, then Ada. You start at "Sofa, right". */
export function createLoungeRoom(host: HTMLElement) {
  const stage = createStage(host, {
    background: "#4a2536",
    fitWidth: 7.9, // crops the empty side edges a little on phones
    fitHeight: 12, // on wide screens, leaves space for the dock
    target: [0, 0.8, -0.1],
    pitch: 0.7,
    maxYaw: 0.7,
  });
  const { room, calm } = stage;
  furnish(room, getComputedStyle(host).fontFamily);

  const people = [
    ...[OUTFITS[0], ...FRIENDS.map((f) => f.look)].map((look) => buildStudent(look, calm)),
    buildTeacher(calm),
  ];
  const places: Place[] = [SEATS["Sofa, right"], ...FRIEND_SEATS.map((s) => SEATS[s]), ADA];
  for (const p of people) room.add(p.group);

  let now = 0;
  let from = places[0];
  let to = places[0];
  let hopAt = -9;
  let waveAt = -9;
  let afterMove = () => {};

  stage.onFrame = (seconds) => {
    now = seconds;
    const k = calm ? 1 : Math.min(1, (now - hopAt) / HOP_SECONDS);
    const ease = 1 - (1 - k) ** 3;
    const [x, y, z, turn] = from.map((v, i) => v + (to[i] - v) * ease);
    places[0] = [x, y + Math.sin(k * Math.PI) * 1.1, z, turn];
    people.forEach((p, i) => {
      const [px, py, pz, pturn] = places[i];
      p.group.position.set(px, py + (calm ? 0 : Math.sin(now * 2.2 + i * 1.4) * 0.018), pz);
      p.group.rotation.y = pturn;
      p.tick(now, i, i === 0 && now - waveAt < WAVE_SECONDS);
    });
    afterMove();
  };

  return {
    dispose: stage.dispose,
    setLook(look: Look) {
      room.remove(people[0].group);
      disposeTree(people[0].group);
      people[0] = buildStudent(look, calm);
      room.add(people[0].group);
    },
    sit(seat: Seat) {
      from = places[0];
      to = SEATS[seat];
      hopAt = now;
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
      const [x, y, z] = places[person];
      return stage.project(x, y + (places[person] === ADA ? 1.95 : 1.55), z);
    },
    seat(seat: Seat) {
      const [x, y, z] = SEATS[seat];
      return stage.project(x, y + 0.3, z);
    },
    door: () => stage.project(DOOR_X, 1.3, -3.86),
  };
}

function furnish(room: T.Group, font: string) {
  const random = seeded(41);
  const trim = "#f3e2c6";
  const plum = "#6b3346";
  const cream = "#f3ead8";
  const yellow = "#efb13c";
  const wood = "#8a5433";

  woodFloor(room, [8.4, 0.3, 8.6], [0, -0.15, 0.1]);
  box(room, [8.4, 4.7, 0.25], "#a4596a", [0, 2.2, -4.15], 0.04);
  box(room, [8.4, 0.34, 0.08], plum, [0, 0.17, -4], 0.02);

  // window
  const view = drawn(660, 420, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 420);
    ["#3d2c68", "#7a4688", "#cf6a8c", "#f1957d", "#fac585"].forEach((c, i) => sky.addColorStop(i / 4, c));
    g.fillStyle = sky;
    g.fillRect(0, 0, 660, 420);
    g.fillStyle = "#fff6df";
    for (let i = 0; i < 26; i++) g.fillRect(random() * 660, random() * 150, 2.5, 2.5);
    g.beginPath();
    g.arc(540, 80, 32, 0, 7);
    g.fill();
    for (let x = 0; x < 660; x += 66) {
      const h = 90 + random() * 150;
      g.fillStyle = "#2f2450";
      g.fillRect(x, 420 - h, 62, h);
      g.fillStyle = "#ffd98a";
      for (let y = 430 - h; y < 410; y += 20)
        for (let i = 8; i < 54; i += 15) if (random() > 0.45) g.fillRect(x + i, y, 8, 10);
    }
  });
  const glass = new T.MeshBasicMaterial({ map: view, toneMapped: false });
  add(room, new T.PlaneGeometry(3.3, 2.1), glass, [0, 2.85, -4]).castShadow = false;
  for (const [w, h, x, y] of [
    [3.6, 0.14, 0, 3.95],
    [3.8, 0.16, 0, 1.76],
    [0.14, 2.2, -1.72, 2.85],
    [0.14, 2.2, 1.72, 2.85],
    [0.08, 2.1, 0, 2.85],
    [3.3, 0.08, 0, 2.95],
  ])
    box(room, [w, h, 0.2], trim, [x, y, -3.95], 0.03);
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++)
      add(room, new T.CapsuleGeometry(0.1, 2.6, 6, 14), "#2f7f86", [s * (1.78 + i * 0.15), 2.65, -3.82]);

  // string lights
  const bulbs = Array.from(
    { length: 15 },
    (_, i) => new T.Vector3(-4 + (i * 8) / 14, 4.3 - 0.22 * Math.sin(((i % 4) / 4) * Math.PI), -3.86),
  );
  add(room, new T.TubeGeometry(new T.CatmullRomCurve3(bulbs), 70, 0.012, 5), "#3a1d2c", [0, 0, 0]);
  const bulbGlow = glow("#ffe0a0", 2.4);
  for (const b of bulbs) ball(room, 0.06, bulbGlow, [b.x, b.y - 0.07, b.z]).castShadow = false;

  // shelf with books
  const shelfX = -3.05;
  const bookColors = ["#e2654f", yellow, "#2f7f86", cream, "#6a55a8", "#ef8fa3", "#4c8fd0"];
  box(room, [1.6, 3.3, 0.1], "#4d2c22", [shelfX, 1.65, -3.92]);
  for (const s of [-1, 1]) box(room, [0.1, 3.3, 0.55], wood, [shelfX + s * 0.78, 1.65, -3.7]);
  for (let i = 0; i < 5; i++) {
    const y = 0.06 + i * 0.8;
    box(room, [1.6, 0.09, 0.55], "#a86a3d", [shelfX, y, -3.7], 0.02);
    if (i === 4) break; // nothing stands on the top board
    for (let x = -0.68; x < 0.62; ) {
      const w = 0.08 + random() * 0.07;
      const h = 0.38 + random() * 0.22;
      if (random() > 0.14) {
        const color = bookColors[Math.floor(random() * bookColors.length)];
        box(room, [w, h, 0.34], color, [shelfX + x + w / 2, y + 0.05 + h / 2, -3.66], 0.015);
      }
      x += w + 0.012;
    }
  }

  // class door
  box(room, [1.36, 2.75, 0.14], trim, [DOOR_X, 1.37, -3.98], 0.03);
  box(room, [1.1, 2.55, 0.16], "#c44f3d", [DOOR_X, 1.3, -3.94], 0.03);
  box(room, [0.7, 0.8, 0.06], glow("#ffd98a", 0.9), [DOOR_X, 1.85, -3.86], 0.02);
  ball(room, 0.06, matte("#ffd98a", { metalness: 0.7, roughness: 0.3 }), [DOOR_X + 0.42, 1.15, -3.82]);
  const sign = drawn(320, 110, (g) => {
    g.fillStyle = "#21484d";
    g.fillRect(0, 0, 320, 110);
    g.fillStyle = "#fdf4df";
    g.font = `600 72px ${font}`;
    g.textAlign = "center";
    g.fillText("Class", 160, 80);
  });
  box(room, [1.3, 0.45, 0.1], "#21484d", [DOOR_X, 3.1, -3.97], 0.04);
  add(room, new T.PlaneGeometry(1.2, 0.41), new T.MeshBasicMaterial({ map: sign }), [DOOR_X, 3.1, -3.91]);

  // rug and sofa
  box(room, [5.3, 0.05, 3.3], cream, [0, 0.03, -0.47], 0.02);
  box(room, [5, 0.06, 3], "#2f7f86", [0, 0.035, -0.47], 0.02);
  box(room, [4.5, 0.065, 2.5], "#3c8f95", [0, 0.037, -0.47], 0.02);
  const sofaZ = -2.95;
  box(room, [3.5, 0.5, 1.25], "#dd9f38", [0, 0.36, sofaZ], 0.14);
  box(room, [3.5, 1.05, 0.42], "#dd9f38", [0, 0.86, sofaZ - 0.5], 0.18);
  for (const s of [-1, 1]) {
    box(room, [0.42, 0.85, 1.3], "#e5a93f", [s * 1.68, 0.5, sofaZ], 0.18);
    box(room, [1.42, 0.26, 1], "#f0ba55", [s * 0.73, 0.62, sofaZ + 0.1], 0.12);
  }
  box(room, [0.55, 0.5, 0.2], "#e2654f", [-1.25, 0.95, sofaZ - 0.12], 0.1).rotation.set(-0.3, 0.3, 0.2);

  // beanbags
  for (const [x, color] of [[-2.55, "#e2654f"], [2.55, "#7a62b8"]] as const) {
    ball(room, 0.78, color, [x, 0.34, -0.35], [1, 0.62, 1]);
    ball(room, 0.56, color, [x, 0.68, -0.73], [1.1, 0.75, 0.7]);
  }

  // table with a book, a mug and a fruit bowl
  const tableZ = -0.71;
  rod(room, 0.85, 0.1, "#b0703f", [0, 0.56, tableZ]).scale.x = 1.15;
  for (const a of [0.8, 2.4, 3.9, 5.5])
    rod(room, 0.05, 0.5, "#7d4a2b", [Math.cos(a) * 0.7, 0.28, tableZ + Math.sin(a) * 0.5]);
  for (const s of [-1, 1])
    box(room, [0.3, 0.03, 0.4], "#fdf4df", [-0.35 + s * 0.15, 0.64, tableZ], 0.01).rotation.z = s * -0.14;
  rod(room, 0.09, 0.18, "#4c8fd0", [0.25, 0.7, tableZ + 0.1]);
  rod(room, 0.17, 0.11, cream, [0.6, 0.67, tableZ - 0.12], 0.22);
  for (let i = 0; i < 6; i++)
    ball(room, 0.06, yellow, [0.6 + Math.cos(i) * 0.1, 0.74, tableZ - 0.12 + Math.sin(i) * 0.1]);

  // desk with stools, a laptop, paper, a pencil pot and books
  const deskZ = 2.94;
  box(room, [4.7, 0.13, 1.05], "#b0703f", [0, 1, deskZ], 0.04);
  for (const s of [-1, 1]) {
    box(room, [1.1, 0.92, 0.9], wood, [s * 1.7, 0.47, deskZ], 0.04);
    rod(room, 0.3, 0.62, plum, [s * 1.1, 0.31, 2.36]);
  }
  box(room, [0.72, 0.48, 0.04], "#cfd6dd", [-1.1, 1.3, deskZ + 0.12], 0.02).rotation.x = 0.25;
  box(room, [0.72, 0.04, 0.46], "#aeb7c0", [-1.1, 1.08, deskZ - 0.16], 0.02);
  box(room, [0.42, 0.02, 0.3], "#fdf4df", [-0.05, 1.08, deskZ], 0.005).rotation.y = 0.2;
  rod(room, 0.09, 0.22, "#e2654f", [0.4, 1.17, deskZ]);
  rod(room, 0.015, 0.38, yellow, [0.38, 1.3, deskZ]).rotation.z = 0.2;
  box(room, [0.44, 0.09, 0.3], "#6a55a8", [1.8, 1.11, deskZ], 0.02);
  box(room, [0.4, 0.09, 0.28], yellow, [1.78, 1.2, deskZ], 0.02).rotation.y = 0.3;

  // plants
  for (const [x, z, size] of [[3.55, -1.65, 1], [-3.4, 3.18, 1.15]]) {
    const plant = new T.Group();
    plant.position.set(x, 0, z);
    plant.scale.setScalar(size);
    room.add(plant);
    rod(plant, 0.2, 0.42, "#d9734f", [0, 0.21, 0], 0.28);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4;
      const out = 0.12 + (i % 3) * 0.09;
      const at: [number, number, number] = [Math.cos(a) * out, 0.68 + i * 0.055, Math.sin(a) * out];
      ball(plant, 0.24, ["#3f8a4f", "#58a85f", "#2f6d41"][i % 3], at, [0.38, 1.25, 0.16])
        .rotation.set(Math.sin(a) * 0.7, -a, -Math.cos(a) * 0.7);
    }
  }

  // cat
  const cat = new T.Group();
  cat.position.set(0, 0.07, 0.59);
  room.add(cat);
  ball(cat, 0.32, cream, [0, 0.16, 0], [1.15, 0.6, 0.85]);
  ball(cat, 0.17, cream, [0.28, 0.2, 0.14]);
  for (const s of [-1, 1]) add(cat, new T.ConeGeometry(0.055, 0.11, 12), "#d9a066", [0.28 + s * 0.09, 0.37, 0.13]);
  add(cat, new T.TorusGeometry(0.27, 0.05, 10, 24, 2.6), "#d9a066", [-0.02, 0.08, 0.1]).rotation.x = Math.PI / 2;

  // lamp, and the light it and the door give
  const lampX = -2.05;
  rod(room, 0.03, 2.3, "#3a1d2c", [lampX, 1.15, -3.1]);
  rod(room, 0.25, 0.05, "#3a1d2c", [lampX, 0.03, -3.1]);
  rod(room, 0.36, 0.5, glow("#ffd590", 1), [lampX, 2.4, -3.1], 0.24).castShadow = false;
  const lampLight = new T.PointLight("#ffb35c", 15, 9);
  lampLight.position.set(lampX, 2.35, -2.7);
  const doorLight = new T.PointLight("#ffcf7a", 4, 5);
  doorLight.position.set(DOOR_X, 2, -3.2);
  room.add(lampLight, doorLight);
}
