// The classroom in 3D: the board, Ada next to it, and the students' portraits.
import * as T from "three";
import {
  add,
  ball,
  books,
  box,
  buildPerson,
  buildTeacher,
  createStage,
  disposeTree,
  drawn,
  group,
  loadPerson,
  merge,
  planks,
  plant,
  rod,
  seeded,
  stringLights,
} from "./kit";
import type { Look } from "./people";

const CREAM = "#f3e6d0";
const BOARD = "#1f4a48";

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
  const things = group(room, [0, 0, 0]);
  furnish(things);
  merge(things);

  const surface = new T.MeshBasicMaterial({ color: BOARD, toneMapped: false });
  add(room, new T.PlaneGeometry(3.6, 2.25), surface, [0.56, 2.2, 0.11]).castShadow = false;
  const lamp = new T.PointLight("#ffb35c", 6, 7);
  lamp.position.set(-2.4, 3.3, 1.6);
  room.add(lamp);

  const ada = buildTeacher(stage.calm);
  ada.group.scale.setScalar(1.4);
  ada.group.position.set(-1.78, 0, 0.8);
  ada.group.rotation.y = 0.2;
  room.add(ada.group);

  let mood: AdaMood = "quiet";
  stage.onFrame = (seconds) => {
    ada.tick(seconds, mood === "pointing");
    if (!stage.calm) ada.group.position.y = mood === "quiet" ? 0 : Math.abs(Math.sin(seconds * 5)) * 0.04;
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

function furnish(room: T.Object3D) {
  planks(room, 8.6, 6, 3);
  box(room, [8.6, 5.6, 0.3], "#b0616f", [0, 2.65, -0.15], 0);
  box(room, [8.6, 0.9, 0.04], "#6b3346", [0, 0.45, 0.01], 0);
  box(room, [8.6, 0.06, 0.08], CREAM, [0, 0.92, 0.02], 0);

  // The board's frame, its ledge, chalk and a sponge
  box(room, [3.84, 2.49, 0.1], CREAM, [0.56, 2.2, 0.05], 0.03);
  box(room, [3.2, 0.06, 0.2], CREAM, [0.56, 0.95, 0.12], 0.015);
  for (const [x, color] of [[-0.4, "#fdf4df"], [-0.25, "#ffd98a"], [-0.12, "#ef8fa3"]] as const)
    rod(room, 0.017, 0.11, color, [x, 0.997, 0.15], 0.017, 6).rotation.z = Math.PI / 2;
  box(room, [0.24, 0.08, 0.1], "#6a55a8", [1.7, 1.02, 0.15], 0.02);

  stringLights(
    room,
    Array.from({ length: 21 }, (_, i) => new T.Vector3(-4.2 + i * 0.42, 3.8 - 0.15 * Math.sin(((i % 4) / 4) * Math.PI), 0.12)),
  );

  // Clock above Ada, with twelve sides, one for each hour
  const clock = group(room, [-1.9, 3.1, 0.05]);
  for (const [radius, depth, color] of [[0.34, 0.1, "#efb13c"], [0.28, 0.12, "#fdf4df"], [0.03, 0.16, "#3a1d2c"]] as const)
    rod(clock, radius, depth, color, [0, 0, 0], radius, 12).rotation.x = Math.PI / 2;
  box(clock, [0.03, 0.2, 0.02], "#3a1d2c", [0, 0.09, 0.07], 0);
  box(clock, [0.14, 0.03, 0.02], "#3a1d2c", [0.06, 0, 0.07], 0);

  // Low bookshelf under the board, with a globe and two books on it
  box(room, [2.6, 0.64, 0.08], "#4d2c22", [1, 0.36, 0.12], 0);
  for (const y of [0.06, 0.7]) box(room, [2.7, 0.08, 0.46], "#b0703f", [1, y, 0.3], 0.015);
  for (const x of [-0.31, 1, 2.31]) box(room, [0.08, 0.64, 0.44], "#8a5433", [x, 0.36, 0.3], 0.015);
  const random = seeded(7);
  for (const x of [-0.25, 1.06]) books(group(room, [x, 0.1, 0.34], 0, 1.35), 0.88, 0.38, random);
  rod(room, 0.11, 0.05, "#8a5433", [0.1, 0.765, 0.32]);
  ball(room, 0.18, "#4c8fd0", [0.1, 0.96, 0.32]);
  ball(room, 0.13, "#58a85f", [0.06, 0.99, 0.385], [1, 0.8, 1], 0);
  box(room, [0.42, 0.08, 0.28], "#6a55a8", [1.1, 0.78, 0.32], 0.012);
  box(room, [0.38, 0.08, 0.26], "#efb13c", [1.08, 0.86, 0.32], 0.012).rotation.y = 0.3;

  const rug = rod(room, 0.98, 0.03, "#2f7f86", [-1.78, 0.01, 0.9], 0.98, 10);
  rug.castShadow = false;
  rod(room, 0.78, 0.03, "#3c8f95", [-1.78, 0.018, 0.9], 0.78, 10).castShadow = false;
  plant(room, [2.3, 0, 1], 1.1);
}

/** Draws each student's head once and returns the pictures as image URLs. */
export async function renderPortraits(looks: Look[]) {
  const model = await loadPerson();
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setSize(256, 256, false);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  scene.background = new T.Color("#a4596a");
  const key = new T.DirectionalLight("#ffe2c4", 2.6);
  key.position.set(2, 3, 4);
  scene.add(key, new T.HemisphereLight("#fff1e2", "#8a5a6a", 1.8));
  const camera = new T.PerspectiveCamera(26, 1, 0.1, 20);

  const pictures = looks.map((look) => {
    const person = buildPerson(model, look, true);
    person.pose("Stand");
    person.tick(0);
    person.group.rotation.y = 0.25;
    scene.add(person.group);
    // The chin sits 70% down, since class tiles cover the rest with a name
    const height = look.style === "bun" ? 0.74 : 0.62;
    const y = 1.405 + 0.2 * height;
    camera.position.set(0, y + 0.03, height / 0.4617);
    camera.lookAt(0, y, 0);
    renderer.render(scene, camera);
    const picture = renderer.domElement.toDataURL();
    scene.remove(person.group);
    disposeTree(person.group);
    return picture;
  });
  renderer.dispose();
  // Frees the WebGL context now; phones only allow a few at a time
  renderer.forceContextLoss();
  return pictures;
}
