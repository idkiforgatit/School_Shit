// Shared 3D parts: the stage (renderer, camera, light, drag to turn), simple
// shapes, and the characters. Rooms are built on top of this in *-room.ts.
import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Look } from "./people";

export type Point = { x: number; y: number };
type Vec3 = [x: number, y: number, z: number];
type Paint = string | T.Material;

export type StageOptions = {
  background: string;
  /** Room size in world units that must stay visible. */
  fitWidth: number;
  fitHeight: number;
  target: Vec3;
  /** Camera angle above the floor, in radians. */
  pitch: number;
  /** How far a drag can turn the room, in radians. 0 turns dragging off. */
  maxYaw: number;
};

export type Stage = ReturnType<typeof createStage>;

export function createStage(host: HTMLElement, o: StageOptions) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none";
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  host.prepend(canvas);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new T.Scene();
  scene.background = new T.Color(o.background);
  const pmrem = new T.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();

  const room = new T.Group();
  scene.add(room);
  const key = new T.DirectionalLight("#ffe2c4", 2.3);
  key.position.set(4.5, 9, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 1, far: 22 });
  key.shadow.normalBias = 0.03;
  const rim = new T.DirectionalLight("#c78cf0", 0.7);
  rim.position.set(-6, 5, -2);
  room.add(key, rim);

  const camera = new T.PerspectiveCamera(26, 1, 1, 120);
  let width = 0;
  let height = 0;
  function fit() {
    if (host.clientWidth === width && host.clientHeight === height) return;
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const distance = Math.max(o.fitWidth / (2 * half * camera.aspect), o.fitHeight / (2 * half));
    const [x, y, z] = o.target;
    // Tall phones look down a little more, so the floor fills the height
    const pitch = camera.aspect < 0.6 ? o.pitch + 0.16 : o.pitch;
    camera.position.set(x, y + Math.sin(pitch) * distance, z + Math.cos(pitch) * distance);
    camera.lookAt(x, y, z);
    camera.updateProjectionMatrix();
  }

  let yaw = 0;
  let touched = false;
  let drag: { x: number; yaw: number } | null = null;
  canvas.onpointerdown = (e) => {
    if (!o.maxYaw) return;
    drag = { x: e.clientX, yaw };
    touched = true;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (drag) yaw = T.MathUtils.clamp(drag.yaw + (e.clientX - drag.x) * 0.006, -o.maxYaw, o.maxYaw);
  };
  canvas.onpointerup = canvas.onpointercancel = () => {
    drag = null;
  };

  const v = new T.Vector3();
  const stage = {
    room,
    /** True when the person asked their device for less motion. */
    calm,
    /** Set by the room; called every frame before drawing, with seconds since start. */
    onFrame: (() => {}) as (seconds: number) => void,
    /** Where a point in the room lands on the host element, in CSS pixels. */
    project(x: number, y: number, z: number): Point {
      v.set(x, y, z).applyMatrix4(room.matrixWorld).project(camera);
      return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height };
    },
    dispose() {
      renderer.setAnimationLoop(null);
      disposeTree(scene);
      env.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
  const start = performance.now();
  renderer.setAnimationLoop(() => {
    const seconds = (performance.now() - start) / 1000;
    fit();
    if (!touched && !calm && o.maxYaw) yaw = Math.sin(seconds * 0.45) * Math.min(0.12, o.maxYaw);
    room.rotation.y = yaw;
    room.updateMatrixWorld();
    camera.updateMatrixWorld();
    stage.onFrame(seconds);
    renderer.render(scene, camera);
  });
  return stage;
}

/** Frees geometry, materials and textures below an object. */
export function disposeTree(root: T.Object3D) {
  root.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    node.geometry.dispose();
    for (const m of [node.material].flat() as (T.Material & { map?: T.Texture | null })[]) {
      m.map?.dispose();
      m.dispose();
    }
  });
}

/* ---------- shapes: each adds a mesh to `to` and returns it ---------- */

export const matte = (color: string, extra: T.MeshStandardMaterialParameters = {}) =>
  new T.MeshStandardMaterial({ color, roughness: 0.82, ...extra });

export const glow = (color: string, strength = 1.6) =>
  matte(color, { emissive: color, emissiveIntensity: strength });

export function add(to: T.Object3D, geometry: T.BufferGeometry, paint: Paint, [x, y, z]: Vec3) {
  const mesh = new T.Mesh(geometry, typeof paint === "string" ? matte(paint) : paint);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  to.add(mesh);
  return mesh;
}

export const box = (to: T.Object3D, [w, h, d]: Vec3, paint: Paint, at: Vec3, radius = 0.05) =>
  add(to, new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w / 2.01, h / 2.01, d / 2.01)), paint, at);

export function ball(to: T.Object3D, radius: number, paint: Paint, at: Vec3, scale: Vec3 = [1, 1, 1]) {
  const mesh = add(to, new T.SphereGeometry(radius, 28, 20), paint, at);
  mesh.scale.set(...scale);
  return mesh;
}

export const rod = (to: T.Object3D, radius: number, h: number, paint: Paint, at: Vec3, topRadius = radius) =>
  add(to, new T.CylinderGeometry(topRadius, radius, h, 24), paint, at);

/** A texture drawn with 2D canvas calls. */
export function drawn(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Same numbers every run, so books and planks don't move between visits. */
export function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export function woodFloor(to: T.Object3D, size: Vec3, at: Vec3) {
  const random = seeded(41);
  const map = drawn(1024, 1024, (g) => {
    for (let y = 0; y < 8; y++)
      for (let x = -1; x < 4; x++) {
        const v = random() * 10 - 5;
        const left = x * 300 + ((y * 110) % 300);
        g.fillStyle = `hsl(${29 + v / 3} 52% ${52 + v}%)`;
        g.fillRect(left, y * 128, 298, 126);
        g.strokeStyle = "rgba(90,48,20,.12)";
        for (let i = 0; i < 7; i++) {
          const yy = y * 128 + 10 + random() * 106;
          g.beginPath();
          g.moveTo(left, yy);
          g.bezierCurveTo(left + 100, yy + 8, left + 200, yy - 8, left + 298, yy);
          g.stroke();
        }
      }
  });
  return box(to, size, matte("#ffffff", { map, roughness: 0.6 }), at, 0.04);
}

/* ---------- characters ---------- */

export type Character = {
  group: T.Group;
  /** Call every frame. `phase` keeps people from blinking and bobbing in step. */
  tick: (seconds: number, phase: number, handUp?: boolean) => void;
};

function blink(eyes: T.Object3D[], seconds: number, phase: number) {
  const shut = (seconds + phase * 1.7) % 4 < 0.13;
  for (const eye of eyes) eye.scale.y = shut ? 0.15 : 1.35;
}

/** A seated student. Origin is the seat; about 1.55 tall including hair. */
export function buildStudent(look: Look, calm: boolean): Character {
  const group = new T.Group();
  const eyes: T.Object3D[] = [];
  const rightArm = new T.Group();
  add(group, new T.CapsuleGeometry(0.25, 0.26, 8, 20), look.top, [0, 0.36, 0]);
  ball(group, 0.36, look.skin, [0, 0.98, 0]);
  for (const s of [-1, 1]) {
    eyes.push(ball(group, 0.042, "#2b1620", [s * 0.13, 0.97, 0.335], [1, 1.35, 0.5]));
    ball(group, 0.05, "#e8806f", [s * 0.21, 0.87, 0.285], [1, 0.6, 0.4]);
    add(group, new T.CapsuleGeometry(0.105, 0.28, 6, 14), look.pants, [s * 0.13, 0.08, 0.28]).rotation.x = Math.PI / 2;
    ball(group, 0.11, "#fdf4df", [s * 0.13, 0.04, 0.52], [1, 0.8, 1.2]);
    const arm = s > 0 ? rightArm : new T.Group();
    arm.position.set(s * 0.25, 0.54, 0);
    arm.rotation.x = -0.35;
    add(arm, new T.CapsuleGeometry(0.075, 0.24, 6, 12), look.top, [s * 0.04, -0.15, 0.06]);
    ball(arm, 0.08, look.skin, [s * 0.05, -0.33, 0.09]);
    group.add(arm);
  }
  add(group, new T.TorusGeometry(0.055, 0.013, 8, 16, Math.PI), "#8c3a3a", [0, 0.885, 0.34]).rotation.z = Math.PI;
  const dome = (radius: number, color: string, tilt: number, cut: number) => {
    const geometry = new T.SphereGeometry(radius, 28, 18, 0, Math.PI * 2, 0, Math.PI * cut);
    add(group, geometry, matte(color, { side: T.DoubleSide }), [0, 1, -0.02]).rotation.x = tilt;
  };
  dome(0.395, look.hair, -0.42, 0.52);
  if (look.style === "long") box(group, [0.7, 0.72, 0.24], look.hair, [0, 0.82, -0.24], 0.12);
  if (look.style === "bun") ball(group, 0.17, look.hair, [0, 1.45, -0.08]);
  if (look.style === "cap") {
    dome(0.42, look.cap ?? look.top, -0.12, 0.42);
    rod(group, 0.27, 0.04, look.cap ?? look.top, [0, 1.12, 0.34]).scale.z = 0.8;
  }
  return {
    group,
    tick(seconds, phase, handUp = false) {
      rightArm.rotation.z = handUp ? 2.15 + (calm ? 0 : Math.sin(seconds * 13) * 0.3) : 0;
      rightArm.rotation.x = handUp ? 0 : -0.35;
      if (!calm) blink(eyes, seconds, phase);
    },
  };
}

/** Ada, the AI teacher: a small robot. Origin is the floor; about 1.8 tall. */
export function buildTeacher(calm: boolean): Character {
  const group = new T.Group();
  const eyes: T.Object3D[] = [];
  box(group, [0.62, 0.62, 0.46], "#f6efe2", [0, 0.55, 0], 0.18);
  box(group, [0.3, 0.16, 0.04], "#e2654f", [0, 0.55, 0.23], 0.02);
  rod(group, 0.24, 0.2, "#cbbda8", [0, 0.14, 0]);
  box(group, [0.86, 0.66, 0.56], "#f6efe2", [0, 1.22, 0], 0.2);
  box(group, [0.68, 0.46, 0.06], matte("#17383c", { roughness: 0.25 }), [0, 1.22, 0.27], 0.03);
  const arms = [-1, 1].map((s) => {
    eyes.push(ball(group, 0.06, glow("#7ff0df", 2), [s * 0.16, 1.24, 0.31], [1, 1.35, 0.4]));
    const arm = new T.Group();
    arm.position.set(s * 0.39, 0.74, 0);
    box(arm, [0.13, 0.42, 0.16], "#cbbda8", [0, -0.18, 0], 0.06);
    group.add(arm);
    return arm;
  });
  rod(group, 0.02, 0.2, "#cbbda8", [0, 1.63, 0]);
  ball(group, 0.06, glow("#7ff0df", 2), [0, 1.76, 0]);
  return {
    group,
    // `handUp` makes Ada point, for example at the board
    tick(seconds, phase, handUp = false) {
      arms[1].rotation.z = handUp ? 1.9 + (calm ? 0 : Math.sin(seconds * 4) * 0.12) : 0;
      if (!calm) blink(eyes, seconds, phase);
    },
  };
}
