// Shared 3D parts: shapes, furniture that stands in several rooms, and the students.
// One unit is one metre.
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { leafPaints, plant } from "./foliage";
import type { Look } from "./people";
import { gatherProps, propPaint } from "./props";
import { dressed, read, surfaced } from "./surface";
import type { Solid } from "./walk";

export type Point = { x: number; y: number };
export type Vec3 = [x: number, y: number, z: number];
/** A colour, or a kind and a colour like "fabric #efb13c" (see surface.ts), or a material. */
export type Paint = string | T.Material;

/** Turns angle `a` towards `b` the short way round. */
export const angleTo = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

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
  new T.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

export const glow = (color: string, strength = 1.6) =>
  matte(color, { emissive: color, emissiveIntensity: strength });

const plain = new Map<string, T.Material>(); // for things that nobody merges

export function add(to: T.Object3D, geometry: T.BufferGeometry, paint: Paint, [x, y, z]: Vec3) {
  if (typeof paint === "string" && !plain.has(paint)) plain.set(paint, matte(read(paint)[1]));
  const mesh = new T.Mesh(geometry, typeof paint === "string" ? plain.get(paint)! : paint);
  if (typeof paint === "string") mesh.userData.paint = paint; // `merge` may join it with others
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  to.add(mesh);
  return mesh;
}

/** A box with rounded edges: nothing real has perfectly sharp ones. `edge` 0 means hardly. */
export function box(to: T.Object3D, [w, h, d]: Vec3, paint: Paint, at: Vec3, edge = 0.02) {
  const thin = Math.min(w, h, d);
  const cut = Math.min(edge || 0.006, thin * (edge ? 0.49 : 0.25));
  return add(to, cut < 0.03 ? bevelled(w / 2, h / 2, d / 2, cut) : new RoundedBoxGeometry(w, h, d, 2, cut), paint, at);
}

/** A sharp box, for parts that have to meet without a seam and for things far away. */
export const block = (to: T.Object3D, size: Vec3, paint: Paint, at: Vec3) => add(to, new T.BoxGeometry(...size), paint, at);

const SIGNS = [-1, 1];
const CORNERS = SIGNS.flatMap((x) => SIGNS.flatMap((y) => SIGNS.map((z) => [x, y, z] as Vec3)));
/** The corners of a box with cut edges as triangles: three points for each of its eight corners, one on every side. */
const BEVELS = (() => {
  const point = (corner: Vec3, axis: number) => CORNERS.findIndex((c) => c.every((s, i) => s === corner[i])) * 3 + axis;
  const flip = (c: Vec3, axis: number) => c.map((s, i) => (i === axis ? -s : s)) as Vec3;
  const faces: number[][] = [];
  for (const c of CORNERS) {
    faces.push([0, 1, 2].map((axis) => point(c, axis)));
    for (const axis of [0, 1, 2]) {
      const [a, b] = [(axis + 1) % 3, (axis + 2) % 3];
      if (c[axis] < 0) faces.push([point(c, a), point(flip(c, axis), a), point(flip(c, axis), b), point(c, b)]); // the edge along this axis
      if (c[a] < 0 && c[b] < 0) faces.push([c, flip(c, a), flip(flip(c, a), b), flip(c, b)].map((q) => point(q, axis))); // the side
    }
  }
  const spot = (i: number) => new T.Vector3(...(CORNERS[Math.floor(i / 3)].map((s, axis) => s * (axis === i % 3 ? 3 : 2)) as Vec3));
  return faces.flatMap((f) => {
    const [p, q, r] = f.map(spot);
    const out = q.clone().sub(p).cross(r.clone().sub(p)).dot(p.clone().add(q).add(r)) > 0;
    const way = out ? f : [...f].reverse();
    return way.length === 3 ? way : [way[0], way[1], way[2], way[0], way[2], way[3]];
  });
})();
function bevelled(w: number, h: number, d: number, cut: number) {
  const half = [w, h, d];
  const spots = CORNERS.flatMap((c) => [0, 1, 2].flatMap((side) => c.map((s, i) => s * (half[i] - (i === side ? 0 : cut)))));
  const normals = CORNERS.flatMap((c) => [0, 1, 2].flatMap((side) => c.map((s, i) => (i === side ? s : 0))));
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(spots, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  geometry.setIndex(BEVELS);
  return geometry;
}

export function ball(to: T.Object3D, radius: number, paint: Paint, at: Vec3, scale: Vec3 = [1, 1, 1], detail = radius < 0.03 ? 1 : radius < 0.1 ? 2 : 3) {
  const mesh = add(to, new T.IcosahedronGeometry(radius, Math.max(1, detail)), paint, at);
  mesh.scale.set(...scale);
  return mesh;
}

/** A tent shape, for roofs: a box whose top is pinched to a ridge along x. */
export function wedge(to: T.Object3D, [w, h, d]: Vec3, paint: Paint, at: Vec3) {
  const geometry = new T.BoxGeometry(w, h, d).toNonIndexed();
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) if (position.getY(i) > 0) position.setZ(i, 0);
  geometry.computeVertexNormals();
  return add(to, geometry, paint, at);
}

/** A round rod. Fewer than six `sides` stay as they are, for things with corners; the rest gets as many as its size needs. */
export const rod = (to: T.Object3D, radius: number, h: number, paint: Paint, at: Vec3, topRadius = radius, sides = 8) =>
  add(to, new T.CylinderGeometry(topRadius, radius, h, sides < 6 ? sides : Math.round(T.MathUtils.clamp(9 + Math.max(radius, topRadius) * 55, 9, 48))), paint, at);

export function group(to: T.Object3D, [x, y, z]: Vec3, turn = 0, scale = 1) {
  const g = new T.Group();
  g.position.set(x, y, z);
  g.rotation.y = turn;
  g.scale.setScalar(scale);
  to.add(g);
  return g;
}

/**
 * Joins every plain-coloured mesh below `root` into one, all leaves into another, and the props of each set into one more,
 * so phones draw a whole room in a few calls. Returns the plain one.
 * `paint` is a material for when many share one; by default it shows what each part is made of.
 */
export function merge(root: T.Object3D, paint: T.Material = surfaced()) {
  root.updateWorldMatrix(true, true);
  const toRoot = root.matrixWorld.clone().invert();
  const old: T.Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof T.Mesh && node.userData.paint) old.push(node);
  });
  const parts = old.map((mesh) => dressed(mesh.geometry, toRoot.clone().multiply(mesh.matrixWorld), mesh.userData.paint));
  for (const mesh of old) mesh.removeFromParent();
  for (const leaf of Object.values(leafPaints())) {
    const cards: T.Mesh[] = [];
    root.traverse((node) => {
      if (node instanceof T.Mesh && node.material === leaf) cards.push(node);
    });
    if (!cards.length) continue;
    const all = cards.map(({ geometry, matrixWorld }) => (geometry.index ? geometry.toNonIndexed() : geometry).applyMatrix4(toRoot.clone().multiply(matrixWorld)));
    for (const mesh of cards) mesh.removeFromParent();
    add(root, mergeGeometries(all), leaf, [0, 0, 0]).castShadow = cards[0].castShadow;
  }
  for (const [set, { shapes, shadow }] of Object.entries(gatherProps(root, toRoot)))
    if (set) add(root, mergeGeometries(shapes), propPaint(set, paint), [0, 0, 0]).castShadow = shadow;
    else {
      // These have the same material as the plain parts. They share corners between triangles, so the others need an index too
      for (const part of parts) part.setIndex(Array.from({ length: part.attributes.position.count }, (_, i) => i));
      parts.push(...shapes);
    }
  return add(root, parts.length ? mergeGeometries(parts) : new T.BufferGeometry(), paint, [0, 0, 0]);
}

export { plant };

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
  const rows = Math.round(depth / 0.19);
  const row = depth / rows;
  block(to, [width, 0.14, depth], "wood #3d2418", [0, -0.1, z]);
  for (let i = 0; i < rows; i++)
    for (let x = -width / 2, first = true; x < width / 2 - 0.01; first = false) {
      const left = width / 2 - x;
      const long = Math.min(left, first ? 0.4 + random() * 1.6 : 1.5 + random() * 0.9);
      const w = left - long < 0.4 ? left : long;
      const color = `floor hsl(${25 + random() * 5}, ${44 + random() * 8}%, ${47 + random() * 9}%)`;
      add(to, new T.PlaneGeometry(w - 0.004, row - 0.004).rotateX(-Math.PI / 2), color, [x + w / 2, 0, z - depth / 2 + (i + 0.5) * row]);
      x += w;
    }
}

/** The floor a finished thing stands on, for `walk`. */
export function footprint(thing: T.Object3D): Solid {
  thing.updateWorldMatrix(true, true);
  const { min, max } = new T.Box3().setFromObject(thing, true); // by its corners, or what is turned gets too much room
  return { x0: min.x, x1: max.x, z0: min.z, z1: max.z };
}

export const COLOR = {
  wall: "#b9717c", plum: "#6b3346", cream: "#f3e6d0", teal: "#2f7f86", coral: "#e2654f", yellow: "#efb13c",
  wood: "#8a5433", oak: "#b0703f", dark: "#3a1d2c", purple: "#6a55a8", blue: "#4c8fd0",
};

/** A full bookshelf against a wall, 1 m wide. */
export function bookshelf(wall: T.Object3D, x: number, seed: number) {
  const random = seeded(seed);
  const shelf = group(wall, [x, 0, 0.17]);
  for (const s of [-1, 1]) box(shelf, [0.05, 1.96, 0.3], COLOR.wood, [s * 0.5, 0.98, 0], 0.01);
  box(shelf, [1, 1.96, 0.03], "#4d2c22", [0, 0.98, -0.14], 0);
  for (let i = 0; i < 5; i++) box(shelf, [0.98, 0.045, 0.3], COLOR.oak, [0, 0.05 + i * 0.47, 0], 0.01);
  books(group(shelf, [-0.46, 0.07, 0.01]), 0.92, 0.36, random);
  books(group(shelf, [-0.46, 0.54, 0.01]), 0.5, 0.36, random);
  books(group(shelf, [-0.1, 1.01, 0.01]), 0.56, 0.36, random);
  books(group(shelf, [-0.46, 1.48, 0.01]), 0.62, 0.34, random);
  if (seed % 2) {
    globe(shelf, 0.12, [0.27, 0.56, 0.02]);
  } else {
    box(shelf, [0.26, 0.2, 0.2], `carpet ${COLOR.coral}`, [0.28, 0.66, 0], 0.03);
  }
  box(shelf, [0.2, 0.26, 0.03], `metal ${COLOR.yellow}`, [-0.3, 1.16, 0], 0.01).rotation.x = -0.12;
  box(shelf, [0.15, 0.2, 0.032], "paper #38929a", [-0.3, 1.16, 0.003], 0).rotation.x = -0.12;
  ball(shelf, 0.075, `gloss ${COLOR.coral}`, [0.34, 1.575, 0.02]);
  plant(shelf, [seed % 2 ? 0.12 : -0.2, 1.95, 0], 0.5);
  return shelf;
}

/** A globe on its stand. */
export function globe(to: T.Object3D, radius: number, [x, y, z]: Vec3) {
  const middle = y + radius * 1.5;
  rod(to, radius * 0.6, radius * 0.16, COLOR.wood, [x, y + radius * 0.08, z], radius * 0.45);
  rod(to, radius * 0.08, radius * 0.5, "metal #c99a45", [x, y + radius * 0.3, z]);
  ball(to, radius, "gloss #3f82bd", [x, middle, z]);
  // Lumps that only just come through the sea
  for (const [a, up, wide] of [[0.5, 0.5, 0.5], [0.95, -0.25, 0.4], [2.3, 0.35, 0.62], [3, -0.1, 0.45], [4.4, 0.45, 0.6], [5.3, -0.45, 0.35]]) {
    const out = radius * (1.012 - wide * wide * 0.5 + 0.02);
    ball(to, radius * wide, "paint #6d9b56", [x + Math.sin(a) * Math.cos(up) * out, middle + Math.sin(up) * out, z + Math.cos(a) * Math.cos(up) * out], [1, 1, 1], 3);
  }
  add(to, new T.TorusGeometry(radius * 1.09, radius * 0.045, 8, 28, Math.PI * 1.15).rotateZ(-1.95), "metal #c99a45", [x, middle, z]);
}

/** A framed poster with a simple shape on it. */
export function poster(wall: T.Object3D, x: number, y: number, w: number, h: number, back: string, front: string, sides = 6) {
  const p = group(wall, [x, y, 0.03]);
  for (const s of [-1, 1]) {
    box(p, [w + 0.06, 0.03, 0.036], COLOR.wood, [0, s * (h / 2 + 0.015), 0]);
    box(p, [0.03, h, 0.036], COLOR.wood, [s * (w / 2 + 0.015), 0, 0]);
  }
  block(p, [w, h, 0.02], `paper ${back}`, [0, 0, 0]);
  add(p, new T.CircleGeometry(w * 0.3, sides), `paper ${front}`, [0, h * 0.08, 0.012]);
  add(p, new T.PlaneGeometry(w * 0.6, 0.03), `paper ${front}`, [0, -h * 0.36, 0.012]);
}

export function mug(to: T.Object3D, [x, y, z]: Vec3, color: string) {
  const wall = [[0, 0.004], [0.03, 0.004], [0.032, 0], [0.036, 0.006], [0.04, 0.085], [0.036, 0.085], [0.034, 0.07]].map(([r, h]) => new T.Vector2(r, h));
  add(to, new T.LatheGeometry(wall, 12), `gloss ${color}`, [x, y, z]);
  add(to, new T.CircleGeometry(0.0345, 12).rotateX(-Math.PI / 2), "gloss #4a2a1c", [x, y + 0.072, z]);
  add(to, new T.TorusGeometry(0.024, 0.006, 5, 10), `gloss ${color}`, [x + 0.045, y + 0.045, z]);
}

/** A stool to sit on in the "Desk" pose. */
export function stool(to: T.Object3D, x: number, z: number, color: string) {
  const s = group(to, [x, 0, z]);
  ball(s, 0.19, `leather ${color}`, [0, 0.43, 0], [1, 0.2, 1]);
  rod(s, 0.175, 0.03, COLOR.wood, [0, 0.4, 0], 0.18);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const leg = group(s, [0, 0, 0], a);
    rod(leg, 0.014, 0.41, COLOR.wood, [0, 0.2, 0.15], 0.021).rotation.x = -0.13;
    rod(leg, 0.009, 0.19, COLOR.wood, [0.075, 0.15, 0.075]).rotation.set(0, Math.PI / 4, Math.PI / 2, "YXZ");
  }
  return s;
}

/** An open laptop on a desk, with its keys towards -z. */
export function laptop(to: T.Object3D, [x, y, z]: Vec3, turn: number, color: string) {
  const l = group(to, [x, y, z], turn);
  box(l, [0.34, 0.016, 0.22], "dull #b9c1c9", [0, 0.008, 0], 0.005);
  box(l, [0.29, 0.002, 0.1], "paint #3b3f4a", [0, 0.0165, 0.035], 0);
  box(l, [0.1, 0.002, 0.06], "dull #a5adb6", [0, 0.0165, -0.065], 0);
  box(l, [0.34, 0.22, 0.012], "dull #cfd6dd", [0, 0.112, 0.145], 0.005).rotation.x = 0.28;
  rod(l, 0.028, 0.006, `gloss ${color}`, [0, 0.12, 0.154], 0.028).rotation.x = Math.PI / 2 + 0.28;
}

/** A row of books between x = 0 and `width`, standing on y = 0. */
export function books(to: T.Object3D, width: number, height: number, random: () => number) {
  const colors = ["#a34a3c", "#c0913f", "#33686b", "#d6c8a6", "#5b4a72", "#76825a", "#3f5f82"];
  for (let x = 0; x < width - 0.05; ) {
    const w = 0.035 + random() * 0.035;
    const h = height * (0.68 + random() * 0.32);
    const lean = random() > 0.9 ? 0.16 : 0;
    if (random() > 0.12)
      block(to, [w, h, 0.15 + random() * 0.05], `leather ${colors[Math.floor(random() * colors.length)]}`, [x + w / 2 + lean * 0.1, h / 2, 0])
        .rotation.z = -lean;
    x += w + 0.006 + lean * 0.18;
  }
}

/** Bulbs on a wire along `points`. */
export function stringLights(to: T.Object3D, points: T.Vector3[], paint: Paint = glow("#ffe0a0", 2.4), size = 0.036) {
  add(to, new T.TubeGeometry(new T.CatmullRomCurve3(points), points.length * 2, 0.006, 4), "#3a1d2c", [0, 0, 0]);
  const bulbs = points.map(({ x, y, z }) => new T.OctahedronGeometry(size, size > 0.04 ? 3 : 1).translate(x, y - size, z));
  add(to, mergeGeometries(bulbs), paint, [0, 0, 0]).castShadow = false;
}

/** String lights along the top of a wall, `long` metres wide. */
export function wallLights(wall: T.Object3D, long: number, y: number, paint: T.Material) {
  const bulbs = Math.round(long / 0.42);
  const spot = (i: number) => new T.Vector3((i / bulbs - 0.5) * (long - 0.3), y - 0.14 * Math.sin(((i % 4) / 4) * Math.PI), 0.1);
  stringLights(wall, Array.from({ length: bulbs + 1 }, (_, i) => spot(i)), paint);
}

/* ---------- characters ---------- */

export type Pose = "Stand" | "Sofa" | "Beanbag" | "Desk" | "Walk" | "Run";
export type Place = { x: number; z: number; turn: number; pose: Pose };
export type Person = ReturnType<typeof buildPerson>;

let model: Promise<GLTF> | undefined; // one file dresses everybody; made by art/person.py

export function loadPerson() {
  model ??= new GLTFLoader().loadAsync("/models/person.glb").then(
    (source) => {
      // The file holds every bone in every clip; these two are only the right arm
      for (const clip of source.animations)
        if (clip.name === "Wave" || clip.name === "HandUp") clip.tracks = clip.tracks.filter((t) => /ArmR|handR/.test(t.name));
      return source;
    },
    (error) => {
      model = undefined; // so the next try loads again
      throw error;
    },
  );
  return model;
}

// How far one second of each clip walks, so feet don't slide
const PACE: Partial<Record<Pose, number>> = { Walk: 0.97, Run: 2.5 };

/** A student. The origin is the floor under them; they face +z. `phase` keeps people from moving in step. */
export function buildPerson(source: GLTF, look: Look, calm: boolean, phase = 0) {
  const body = clone(source.scene);
  const paints: Record<string, T.MeshStandardMaterial> = {};
  body.traverse((node) => {
    if (!(node instanceof T.SkinnedMesh)) return;
    const { name, color } = node.material as T.MeshStandardMaterial;
    paints[name] ??= matte("#ffffff", { flatShading: false });
    paints[name].color.copy(color);
    node.material = paints[name];
    node.castShadow = !["White", "Iris", "Dark", "Lip"].includes(name); // too small to matter
    node.receiveShadow = true;
    node.frustumCulled = false; // its box is that of the standing pose
  });
  const part = (name: string) => body.getObjectByName(name)!;
  const eyes = part("eyes");

  const mixer = new T.AnimationMixer(body);
  const clips = Object.fromEntries(source.animations.map((c) => [c.name, mixer.clipAction(c)]));
  for (const clip of Object.values(clips)) {
    clip.play().setEffectiveWeight(0);
    clip.time = (phase * 1.3) % clip.getClip().duration;
  }
  const { Wave, HandUp, ...poses } = clips;
  let current: Pose = "Stand";
  let fresh = true;
  let last = 0;

  function dress(next: Look) {
    const colors: Record<string, string> = {
      Skin: next.skin,
      Hair: next.hair,
      Top: next.top,
      Trim: next.top,
      Pants: next.pants,
      Cuff: next.pants,
      Shoe: next.shoes,
      Cap: next.cap ?? next.top,
    };
    for (const [name, color] of Object.entries(colors)) paints[name].color.set(color);
    paints.Trim.color.offsetHSL(0, 0, -0.07);
    paints.Cuff.color.offsetHSL(0, -0.05, 0.1);
    for (const style of ["short", "long", "bun", "cap"]) part(`Hair_${style}`).visible = style === next.style;
    part("Hoodie").visible = part("Hands").visible = Boolean(next.hoodie);
    part("Tee").visible = part("Arms").visible = !next.hoodie;
  }
  dress(look);

  return {
    group: body,
    head: part("head"),
    dress,
    /** What the body does from now on. `speed` is for walking, in metres a second. */
    pose(name: Pose, speed = 0) {
      current = name;
      const pace = PACE[name];
      if (pace) clips[name].timeScale = Math.max(0.6, speed / pace);
    },
    /** Call every frame. `arm` lays a wave or a raised hand over the pose. */
    tick(seconds: number, arm?: "Wave" | "HandUp") {
      const delta = Math.min(0.1, seconds - last);
      last = seconds;
      const k = calm || fresh ? 1 : 1 - Math.exp(-delta * 10);
      fresh = false;
      for (const [name, clip] of Object.entries(poses))
        clip.weight += (Number(name === current) - clip.weight) * k;
      for (const [name, clip] of [["Wave", Wave], ["HandUp", HandUp]] as const) {
        // Clips share a bone by weight, and the poses add up to 1: this makes the arm count for `up` of it
        const up = clip.weight / (1 + clip.weight);
        const next = Math.min(0.98, up + (Number(name === arm) - up) * k);
        clip.weight = next / (1 - next);
      }
      for (const clip of Object.values(clips)) clip.setEffectiveWeight(clip.weight < 0.002 ? 0 : clip.weight);
      mixer.update(calm && !PACE[current] ? 0 : delta);
      eyes.scale.y = !calm && (seconds + phase * 1.7) % 4 < 0.13 ? 0.12 : 1;
    },
  };
}
