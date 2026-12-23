// Shared 3D parts: the stage (renderer, camera, light, drag to turn), low-poly
// shapes, and the characters. Rooms are built on top of this in *-room.ts.
// One unit is one metre.
import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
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
  Object.assign(key.shadow.camera, { left: -4.6, right: 4.6, top: 4.6, bottom: -4.6, near: 1, far: 20 });
  key.shadow.normalBias = 0.02;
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

/* ---------- low-poly shapes: each adds a mesh to `to` and returns it ---------- */

export const matte = (color: string, extra: T.MeshStandardMaterialParameters = {}) =>
  new T.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });

export const glow = (color: string, strength = 1.6) =>
  matte(color, { emissive: color, emissiveIntensity: strength });

export function add(to: T.Object3D, geometry: T.BufferGeometry, paint: Paint, [x, y, z]: Vec3) {
  const mesh = new T.Mesh(geometry, typeof paint === "string" ? matte(paint) : paint);
  mesh.userData.plain = typeof paint === "string"; // `merge` may join it with others
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  to.add(mesh);
  return mesh;
}

/** A box with cut-off edges. `edge` 0 leaves them sharp. */
export function box(to: T.Object3D, [w, h, d]: Vec3, paint: Paint, at: Vec3, edge = 0.02) {
  const cut = Math.min(edge, w / 2.01, h / 2.01, d / 2.01);
  return add(to, cut ? new RoundedBoxGeometry(w, h, d, 1, cut) : new T.BoxGeometry(w, h, d), paint, at);
}

export function ball(to: T.Object3D, radius: number, paint: Paint, at: Vec3, scale: Vec3 = [1, 1, 1], detail = 1) {
  const mesh = add(to, new T.IcosahedronGeometry(radius, detail), paint, at);
  mesh.scale.set(...scale);
  return mesh;
}

export const rod = (to: T.Object3D, radius: number, h: number, paint: Paint, at: Vec3, topRadius = radius, sides = 8) =>
  add(to, new T.CylinderGeometry(topRadius, radius, h, sides), paint, at);

export function group(to: T.Object3D, [x, y, z]: Vec3, turn = 0, scale = 1) {
  const g = new T.Group();
  g.position.set(x, y, z);
  g.rotation.y = turn;
  g.scale.setScalar(scale);
  to.add(g);
  return g;
}

/** Joins every plain-coloured mesh below `root` into one, so phones draw a whole room in a few calls. */
export function merge(root: T.Object3D) {
  root.updateWorldMatrix(true, true);
  const toRoot = root.matrixWorld.clone().invert();
  const parts: T.BufferGeometry[] = [];
  const old: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[] = [];
  root.traverse((node) => {
    if (node instanceof T.Mesh && node.userData.plain) old.push(node);
  });
  for (const mesh of old) {
    const part = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    part.deleteAttribute("uv");
    part.applyMatrix4(toRoot.clone().multiply(mesh.matrixWorld));
    const { r, g, b } = mesh.material.color;
    const colors = new Float32Array(part.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
    part.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(part);
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  const whole = add(root, mergeGeometries(parts), matte("#ffffff", { vertexColors: true }), [0, 0, 0]);
  for (const part of parts) part.dispose();
  return whole;
}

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

/** A plank floor whose top is at y = 0, centred on (0, z). */
export function planks(to: T.Object3D, width: number, depth: number, z: number) {
  const random = seeded(41);
  const rows = Math.round(depth / 0.3);
  const row = depth / rows;
  box(to, [width, 0.14, depth], "#6b3d28", [0, -0.1, z], 0);
  for (let i = 0; i < rows; i++)
    for (let x = -width / 2, first = true; x < width / 2 - 0.01; first = false) {
      const left = width / 2 - x;
      const long = Math.min(left, first ? 0.5 + random() * 1.1 : 1.3 + random() * 0.6);
      const w = left - long < 0.4 ? left : long;
      const color = `hsl(${24 + random() * 5}, ${46 + random() * 8}%, ${50 + random() * 9}%)`;
      box(to, [w - 0.012, 0.05, row - 0.012], color, [x + w / 2, -0.025, z - depth / 2 + (i + 0.5) * row], 0);
      x += w;
    }
}

/** A row of books between x = 0 and `width`, standing on y = 0. */
export function books(to: T.Object3D, width: number, height: number, random: () => number) {
  const colors = ["#e2654f", "#efb13c", "#2f7f86", "#f3ead8", "#6a55a8", "#ef8fa3", "#4c8fd0"];
  for (let x = 0; x < width - 0.05; ) {
    const w = 0.035 + random() * 0.035;
    const h = height * (0.68 + random() * 0.32);
    const lean = random() > 0.9 ? 0.16 : 0;
    if (random() > 0.12)
      box(to, [w, h, 0.19], colors[Math.floor(random() * colors.length)], [x + w / 2 + lean * 0.1, h / 2, 0], 0.006)
        .rotation.z = -lean;
    x += w + 0.006 + lean * 0.18;
  }
}

/** A pot plant about 1 m tall. */
export function plant(to: T.Object3D, at: Vec3, scale = 1) {
  const g = group(to, at, at[0], scale);
  rod(g, 0.12, 0.26, "#d9734f", [0, 0.13, 0], 0.17);
  rod(g, 0.15, 0.02, "#4d2c22", [0, 0.255, 0]);
  const greens = ["#3f8a4f", "#5fae62", "#2f6d41"];
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4;
    const tilt = 0.95 - i * 0.075;
    const stem = group(g, [0, 0.24, 0]);
    stem.rotation.set(0, a, 0);
    const lean = group(stem, [0, 0, 0]);
    lean.rotation.x = tilt;
    const long = 0.3 + (i % 3) * 0.09 + i * 0.018;
    rod(lean, 0.008, long, "#2f6d41", [0, long / 2, 0], 0.006, 5);
    const leaf = add(lean, new T.OctahedronGeometry(0.15), greens[i % 3], [0, long + 0.12, 0.02]);
    leaf.scale.set(0.62, 1.15, 0.14);
    leaf.rotation.x = 0.35;
  }
}

/** Bulbs on a wire along `points`. */
export function stringLights(to: T.Object3D, points: T.Vector3[]) {
  add(to, new T.TubeGeometry(new T.CatmullRomCurve3(points), points.length * 3, 0.007, 4), "#3a1d2c", [0, 0, 0]);
  const bulbs = points.map(({ x, y, z }) => new T.IcosahedronGeometry(0.036, 0).translate(x, y - 0.04, z));
  add(to, mergeGeometries(bulbs), glow("#ffe0a0", 2.4), [0, 0, 0]).castShadow = false;
}

/* ---------- characters ---------- */

export type Pose = "Stand" | "Sofa" | "Beanbag" | "Desk";
export type Person = ReturnType<typeof buildPerson>;

let model: Promise<GLTF> | undefined; // one file dresses everybody; made by art/person.py

export function loadPerson() {
  model ??= new GLTFLoader().loadAsync("/models/person.glb").then(
    (source) => {
      // The file holds every bone in every clip; a wave is only the right arm
      const wave = source.animations.find((clip) => clip.name === "Wave")!;
      wave.tracks = wave.tracks.filter((track) => /ArmR|handR/.test(track.name));
      return source;
    },
    (error) => {
      model = undefined; // so the next try loads again
      throw error;
    },
  );
  return model;
}

/** A student. The origin is the floor under them; they face +z. `phase` keeps people from moving in step. */
export function buildPerson(source: GLTF, look: Look, calm: boolean, phase = 0) {
  const body = clone(source.scene);
  const paints: Record<string, T.MeshStandardMaterial> = {};
  body.traverse((node) => {
    if (!(node instanceof T.SkinnedMesh)) return;
    const { name, color } = node.material as T.MeshStandardMaterial;
    if (!paints[name]) {
      // Eyes, mouth and eyebrows are flat pieces, so they need both sides
      const flat = ["Dark", "White", "Lip", "Hair"].includes(name);
      paints[name] = matte("#ffffff", { side: flat ? T.DoubleSide : T.FrontSide });
      paints[name].color.copy(color);
    }
    node.material = paints[name];
    node.castShadow = node.receiveShadow = true;
    node.frustumCulled = false; // its box is that of the standing pose
  });
  const part = (name: string) => body.getObjectByName(name)!;
  const eyes = part("eyes");

  const mixer = new T.AnimationMixer(body);
  const clips = Object.fromEntries(source.animations.map((c) => [c.name, mixer.clipAction(c)]));
  const wave = clips.Wave;
  wave.weight = 0;
  wave.play();
  let current: T.AnimationAction | undefined;
  let last = 0;
  let raised = 0;

  function dress(next: Look) {
    const colors: Record<string, string> = {
      Skin: next.skin,
      Arm: next.hoodie ? next.top : next.skin,
      Hair: next.hair,
      Top: next.top,
      Pants: next.pants,
      Shoe: next.shoes,
      Cap: next.cap ?? next.top,
    };
    for (const [name, color] of Object.entries(colors)) paints[name].color.set(color);
    for (const style of ["short", "long", "bun", "cap"]) part(`Hair_${style}`).visible = style === next.style;
    part("Hood").visible = Boolean(next.hoodie);
  }
  dress(look);

  return {
    group: body,
    head: part("head"),
    dress,
    pose(name: Pose, fade = 0) {
      const next = clips[name];
      if (next === current) return;
      next.reset().play();
      next.time = (phase * 1.3) % next.getClip().duration;
      if (current && fade && !calm) current.crossFadeTo(next, fade);
      else current?.stop();
      current = next;
    },
    /** Call every frame. */
    tick(seconds: number, handUp = false) {
      const delta = Math.min(0.1, seconds - last);
      last = seconds;
      raised = calm ? Number(handUp) : raised + (Number(handUp) - raised) * Math.min(1, delta * 9);
      // Clips share a bone by weight: this makes the wave count for `raised` of the arm
      wave.weight = raised / (1.02 - raised);
      mixer.update(calm ? 0 : delta);
      eyes.scale.y = !calm && (seconds + phase * 1.7) % 4 < 0.13 ? 0.12 : 1;
    },
  };
}

/** Ada, the AI teacher: a small robot. The origin is the floor; about 1.5 tall. */
export function buildTeacher(calm: boolean) {
  const body = new T.Group();
  const shell = "#f6efe2";
  const coral = "#e2654f";
  const teal = "#2f7f86";
  rod(body, 0.13, 0.05, "#cbbda8", [0, 0.09, 0], 0.17);
  rod(body, 0.17, 0.12, teal, [0, 0.18, 0], 0.24);
  rod(body, 0.24, 0.34, shell, [0, 0.41, 0], 0.27);
  rod(body, 0.27, 0.16, shell, [0, 0.66, 0], 0.15);
  rod(body, 0.275, 0.05, coral, [0, 0.56, 0], 0.275);
  rod(body, 0.07, 0.1, "#cbbda8", [0, 0.78, 0]);
  const head = group(body, [0, 1.06, 0]);
  box(head, [0.62, 0.48, 0.42], shell, [0, 0, 0], 0.1);
  box(head, [0.5, 0.34, 0.05], matte("#17383c", { roughness: 0.3 }), [0, 0, 0.2], 0.03);
  rod(head, 0.014, 0.14, "#cbbda8", [0, 0.3, 0]);
  ball(head, 0.045, glow("#7ff0df", 2), [0, 0.4, 0]);
  const light = glow("#7ff0df", 2);
  const eyes = [-1, 1].map((s) => {
    rod(head, 0.1, 0.06, coral, [s * 0.33, 0, 0]).rotation.z = Math.PI / 2;
    const eye = rod(head, 0.043, 0.02, light, [s * 0.11, 0.03, 0.228]);
    eye.rotation.x = Math.PI / 2;
    return eye;
  });
  for (const [x, y] of [[-0.05, -0.075], [0, -0.09], [0.05, -0.075]])
    box(head, [0.052, 0.018, 0.01], light, [x, y, 0.228], 0).rotation.z = x * 6;
  const arms = [-1, 1].map((s) => {
    const arm = group(body, [s * 0.25, 0.66, 0]);
    ball(arm, 0.07, teal, [0, 0, 0]);
    rod(arm, 0.045, 0.26, shell, [s * 0.03, -0.17, 0], 0.035).rotation.z = s * 0.12;
    ball(arm, 0.06, teal, [s * 0.05, -0.33, 0]);
    merge(arm);
    return arm;
  });
  merge(head);
  merge(body); // what is left: the parts that don't move on their own
  return {
    group: body,
    /** Call every frame. */
    tick(seconds: number, pointing = false) {
      const still = calm ? 0 : seconds;
      arms[1].rotation.z = pointing ? 1.9 + Math.sin(still * 4) * 0.12 : 0.08;
      arms[0].rotation.z = -0.08;
      head.rotation.z = Math.sin(still * 1.3) * 0.04;
      head.rotation.y = Math.sin(still * 0.7) * 0.12;
      for (const eye of eyes) eye.scale.z = !calm && seconds % 4 < 0.13 ? 0.12 : 1.35;
    },
  };
}
