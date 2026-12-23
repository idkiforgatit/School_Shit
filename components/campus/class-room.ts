// The classroom in 3D: the board, Ada next to it, and the students' portraits.
import * as T from "three";
import {
  add,
  ball,
  box,
  buildStudent,
  buildTeacher,
  createStage,
  disposeTree,
  drawn,
  glow,
  rod,
  seeded,
  woodFloor,
} from "./kit";
import type { Look } from "./people";

const TRIM = "#f3e2c6";
const BOARD = "#1f4a48";
const BOOKS = ["#e2654f", "#efb13c", "#2f7f86", "#f3ead8", "#6a55a8", "#ef8fa3", "#4c8fd0"];

export type AdaMood = "quiet" | "talking" | "pointing";

export function createClassRoom(host: HTMLElement) {
  const stage = createStage(host, {
    background: "#4a2536",
    fitWidth: 5.2,
    fitHeight: 3.9,
    target: [0, 1.75, 0],
    pitch: 0.18,
    maxYaw: 0.25,
  });
  const { room } = stage;

  // The wall's face is at z = 0, where the room turns, so the board stays in view
  woodFloor(room, [8.6, 0.3, 8.6], [0, -0.15, 4]);
  box(room, [8.6, 5.6, 0.3], "#a4596a", [0, 2.65, -0.15], 0.04);
  box(room, [8.6, 0.34, 0.08], "#6b3346", [0, 0.17, 0.04], 0.02);

  box(room, [3.84, 2.49, 0.1], TRIM, [0.56, 2.2, 0.05]);
  box(room, [3.2, 0.06, 0.2], TRIM, [0.56, 0.95, 0.12], 0.02);
  const surface = new T.MeshBasicMaterial({ color: BOARD, toneMapped: false });
  add(room, new T.PlaneGeometry(3.6, 2.25), surface, [0.56, 2.2, 0.11]).castShadow = false;

  addProps(room);

  rod(room, 0.95, 0.04, "#2f7f86", [-1.72, 0.02, 0.85]);
  const ada = buildTeacher(stage.calm);
  ada.group.scale.setScalar(1.2);
  ada.group.position.set(-1.72, 0, 0.75);
  ada.group.rotation.y = 0.2;
  room.add(ada.group);

  let mood: AdaMood = "quiet";
  stage.onFrame = (seconds) => {
    ada.tick(seconds, 0, mood === "pointing");
    if (stage.calm) return;
    ada.group.position.y = mood === "quiet" ? 0 : Math.abs(Math.sin(seconds * 5)) * 0.04;
    ada.group.rotation.z = Math.sin(seconds * 1.6) * 0.02;
  };

  const font = getComputedStyle(host).fontFamily;
  return {
    dispose: stage.dispose,
    setAda(next: AdaMood) {
      mood = next;
    },
    /** Up to three lines, lined up at the equals sign, the newest in yellow. */
    setBoard(lines: string[]) {
      surface.map?.dispose();
      surface.map = drawn(1024, 640, (g) => {
        g.fillStyle = BOARD;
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
    },
  };
}

function addProps(room: T.Object3D) {
  // String lights
  const bulbs = Array.from(
    { length: 15 },
    (_, i) => new T.Vector3(-4.2 + i * 0.6, 3.78 - 0.16 * Math.sin(((i % 4) / 4) * Math.PI), 0.12),
  );
  add(room, new T.TubeGeometry(new T.CatmullRomCurve3(bulbs), 70, 0.012, 5), "#3a1d2c", [0, 0, 0]);
  for (const { x, y, z } of bulbs) ball(room, 0.06, glow("#ffe0a0", 2.4), [x, y - 0.07, z]).castShadow = false;
  const lamp = new T.PointLight("#ffb35c", 6, 7);
  lamp.position.set(-2.4, 3.3, 1.6);
  room.add(lamp);

  // Clock above Ada
  rod(room, 0.34, 0.1, "#dd9f38", [-1.9, 3.1, 0.05]).rotation.x = Math.PI / 2;
  rod(room, 0.28, 0.12, "#fdf4df", [-1.9, 3.1, 0.05]).rotation.x = Math.PI / 2;
  box(room, [0.03, 0.2, 0.02], "#3a1d2c", [-1.9, 3.19, 0.13], 0.01);
  box(room, [0.14, 0.03, 0.02], "#3a1d2c", [-1.84, 3.1, 0.13], 0.01);

  // Low bookshelf under the board
  box(room, [2.6, 0.64, 0.08], "#4d2c22", [1, 0.36, 0.12], 0.02);
  for (const y of [0.06, 0.7]) box(room, [2.7, 0.08, 0.46], "#a86a3d", [1, y, 0.3], 0.02);
  for (const x of [-0.31, 1, 2.31]) box(room, [0.08, 0.64, 0.44], "#8a5433", [x, 0.36, 0.3], 0.02);
  const random = seeded(7);
  for (const start of [-0.24, 1.07]) {
    for (let x = start; x < start + 1.05; ) {
      const w = 0.08 + random() * 0.07;
      const h = 0.34 + random() * 0.18;
      const color = BOOKS[Math.floor(random() * BOOKS.length)];
      if (random() > 0.14) box(room, [w, h, 0.3], color, [x + w / 2, 0.1 + h / 2, 0.32], 0.015);
      x += w + 0.012;
    }
  }

  // On the shelf: a globe and two books
  rod(room, 0.11, 0.05, "#8a5433", [0.1, 0.765, 0.32]);
  ball(room, 0.18, "#4c8fd0", [0.1, 0.96, 0.32]);
  ball(room, 0.13, "#58a85f", [0.06, 0.99, 0.385], [1, 0.8, 1]);
  box(room, [0.42, 0.08, 0.28], "#6a55a8", [1.1, 0.78, 0.32], 0.02);
  box(room, [0.38, 0.08, 0.26], "#efb13c", [1.08, 0.86, 0.32], 0.02).rotation.y = 0.3;

  const plant = new T.Group();
  plant.position.set(2.1, 0, 1);
  plant.scale.setScalar(0.75);
  room.add(plant);
  rod(plant, 0.2, 0.42, "#d9734f", [0, 0.21, 0], 0.28);
  for (let i = 0; i < 11; i++) {
    const angle = i * 2.4;
    const out = 0.12 + (i % 3) * 0.09;
    const green = ["#3f8a4f", "#58a85f", "#2f6d41"][i % 3];
    const at: [number, number, number] = [Math.cos(angle) * out, 0.68 + i * 0.055, Math.sin(angle) * out];
    ball(plant, 0.24, green, at, [0.38, 1.25, 0.16]).rotation.set(Math.sin(angle) * 0.7, -angle, -Math.cos(angle) * 0.7);
  }
}

/** Draws each student's head once and returns the pictures as image URLs. */
export function renderPortraits(looks: Look[]) {
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setSize(256, 256, false);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  scene.background = new T.Color("#a4596a");
  const key = new T.DirectionalLight("#ffe2c4", 2.3);
  key.position.set(2, 3, 4);
  scene.add(key, new T.HemisphereLight("#fff1e2", "#8a5a6a", 1.8));
  const camera = new T.PerspectiveCamera(26, 1, 0.1, 20);
  camera.position.set(0, 1.1, 3);
  camera.lookAt(0, 0.96, 0);

  const pictures = looks.map((look) => {
    const { group } = buildStudent(look, true);
    group.rotation.y = 0.2;
    scene.add(group);
    renderer.render(scene, camera);
    const picture = renderer.domElement.toDataURL();
    scene.remove(group);
    disposeTree(group);
    return picture;
  });
  renderer.dispose();
  // Frees the WebGL context now; phones only allow a few at a time
  renderer.forceContextLoss();
  return pictures;
}
