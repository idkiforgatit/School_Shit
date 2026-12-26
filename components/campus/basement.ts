// The cellar of the school, which the students took over: sofas, games and the arch to the underground railway.
// And the stairs down to it, in the floor of the lounge. Its things are modelled in art/props/basement.json.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { add, ball, block, box, breathe, footprint, group, merge, mergeGently, rod, seeded, stringLights, type Vec3 } from "./kit";
import { ARCADE, ARCH, BASEMENT, DRUM, FOOT, HOCKEY, LOW, OLD_TV, SEATS, STAIRS } from "./plan";
import { prop } from "./props";
import { sign } from "./shell";
import type { Stage } from "./stage";
import { rug } from "./soft";
import { surfaced } from "./surface";
import type { Solid } from "./walk";
import { t } from "./say";
import { createCameraBoom, volume } from "./camera";
import { createHatch, HOLE } from "./secret";
import { file } from "./file";

/** A wall or ceiling that hides while it is between the camera and you, like in building.ts. */
export type Hide = { whole: T.Object3D; box: T.Box3; axis: "x" | "y" | "z"; plane: number };
export type Lamp = { at: Vec3; strength: number; color?: string };

/** Where each picture is on the sheet: x, y, width and height. Printed by art/basement_art.py. */
const SHEET = [1536, 1280];
const ART = {
  "field": [4, 4, 380, 726], "underground": [4, 738, 420, 84], "jukebox": [4, 830, 220, 416], "cooler": [232, 830, 190, 396],
  "banner": [430, 830, 384, 140], "line": [430, 978, 380, 196], "side-a": [392, 4, 150, 324], "side-b": [392, 336, 150, 324],
  "carpet": [818, 978, 306, 216], "score": [1132, 4, 300, 200], "wheel": [822, 4, 230, 230], "disco": [550, 4, 160, 226], "chess": [550, 238, 160, 226],
  "wanted": [550, 472, 160, 220], "rules": [1132, 212, 160, 212], "snake-0": [1300, 212, 200, 148], "twos-0": [1300, 368, 200, 148],
  "mines-0": [822, 242, 200, 148], "snake-1": [822, 398, 200, 148], "twos-1": [1030, 432, 200, 148], "mines-1": [822, 554, 200, 148],
  "snake-sign": [430, 1202, 200, 72], "twos-sign": [638, 1202, 200, 72], "mines-sign": [846, 1202, 200, 72], "cooler-sign": [1054, 1202, 200, 70],
  "spin": [432, 700, 190, 120], "tv-0": [1262, 524, 180, 144], "tv-1": [1030, 588, 180, 144], "boxes": [822, 710, 160, 144],
  "pizza": [990, 740, 150, 150], "comic": [1132, 898, 100, 136], "board": [1148, 740, 130, 130], "cover": [630, 700, 110, 110],
  "crisps-a": [822, 862, 74, 104], "crisps-b": [904, 862, 74, 104], "photo-0": [1450, 524, 76, 92], "photo-1": [1450, 624, 76, 92],
  "photo-2": [1440, 4, 76, 92], "photo-3": [1440, 104, 76, 92], "dial": [1060, 4, 60, 60], "card-a": [1218, 676, 40, 56], "card-k": [1266, 676, 40, 56],
  "card-back": [1238, 432, 40, 56],
} as const;
type Art = keyof typeof ART;

const { x0, x1, z0, z1 } = BASEMENT;
const MIDDLE = (x0 + x1) / 2;
const THICK = 0.3; // the east wall, which takes it from the room
const EAST = x1 - THICK;
const TALL = LOW + 0.28; // the top of its vaults; LOW is the underside of their beams
const OVER = 4.8; // the ceiling goes on over what is cut away, or a phone would show nothing but dark there
const DADO = 1.18; // how high the darker paint goes
const [UPPER, LOWER, LINE, BARE] = ["brick #d3c5a4", "brick #46645a", "brick #2c2a27", "brick #7d4f3f"];
const IRON = "dull #33322f";
const RUSTY = "chipped #6a3a30";
const COURSE = 1.75 / 23; // one row of bricks, as in surface.ts
const BRICK = 1.75 / 8;

const space = (x: [number, number], y: [number, number], z: [number, number]) => new T.Box3(new T.Vector3(x[0], y[0], z[0]), new T.Vector3(x[1], y[1], z[1]));
const near = (d: number, reach: number) => Math.exp(-Math.max(0, d) / reach);

/** Light of the machines on the floor in front of them: where, and how much more red, green and blue. */
const SHINE = [[309.25, -4.2, 1.6, 0.8, 0.1], [310.54, -4.1, 0.1, 0.9, 0.3], [311.4, -4.1, 0.9, 0.6, 0.2], [312.26, -4.1, 0.2, 0.5, 1.4], [305.2, 4.15, 1, 0.95, 0.8], [304.4, -3.75, 0.7, 0.3, 0.9]];

/** Changes the colours of the first `count` corners of a merged mesh by where they are. */
export function tone(mesh: T.Mesh, count: number, at: (spot: T.Vector3, color: T.Color) => void) {
  const { position, color } = mesh.geometry.attributes;
  const [spot, c] = [new T.Vector3(), new T.Color()];
  for (let i = 0; i < count; i++) {
    at(spot.fromBufferAttribute(position, i), c.fromBufferAttribute(color, i));
    color.setXYZ(i, c.r, c.g, c.b);
  }
}

/** A sheet of `across` by `up` pieces that lies where `spot` puts it, 0 to 1 both ways. Returns how many corners it has once merged. */
export function sheet(to: T.Object3D, paint: string, [across, up]: [number, number], spot: (u: number, v: number) => Vec3, metres?: [number, number]) {
  const geometry = new T.PlaneGeometry(1, 1, across, up);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [u, v] = [uv.getX(i), uv.getY(i)];
    position.setXYZ(i, ...spot(u, v));
    if (metres) uv.setXY(i, u * metres[0], v * metres[1]);
  }
  geometry.computeVertexNormals();
  if (metres) geometry.userData.metres = true;
  add(to, geometry, paint, [0, 0, 0]);
  return across * up * 6;
}

/** How high the arch is, `u` metres from its middle. */
const SPRING = 1.86;
const archAt = (u: number) => {
  const [half, rise] = [ARCH.wide / 2, ARCH.high - SPRING];
  const r = (half * half + rise * rise) / (2 * rise);
  return ARCH.high - r + Math.sqrt(Math.max(0, r * r - u * u));
};

/** Painted brick from one x to another, with the paint gone in places. `low` is where it begins. */
function painted(to: T.Object3D, [a, b]: [number, number], seed: number) {
  const pieces = Math.max(1, Math.round((b - a) / 0.35));
  const part = (paint: string, low: number, high: number, rows: number) => sheet(to, paint, [pieces, rows], (u, v) => [a + (b - a) * u, low + (high - low) * v, 0]);
  const count = part(LOWER, 0, DADO, 5) + part(LINE, DADO, DADO + COURSE, 1) + part(UPPER, DADO + COURSE, TALL, 6);
  // Where it has come off, whole bricks show
  const random = seeded(seed);
  const row = (i: number) => (i + 0.5) * COURSE;
  const brick = (x: number, i: number, long: number, paint = BARE) => {
    const [left, right] = [Math.max(a, x), Math.min(b, x + long)];
    if (right - left > 0.03 && row(i) < LOW - 0.1) add(to, new T.PlaneGeometry(right - left - 0.008, COURSE - 0.008), paint, [(left + right) / 2, row(i), 0.002]);
  };
  for (let n = 0; n < (b - a) * 0.55; n++) {
    const [x, y] = [a + random() * (b - a), random() < 0.6 ? Math.floor(random() * 5) : 12 + Math.floor(random() * 20)];
    const tall = 2 + Math.floor(random() * 5);
    for (let i = 0; i < tall; i++) {
      const wide = Math.max(1, Math.round((1 - Math.abs(i / tall - 0.4)) * (1 + random() * 4)));
      brick(Math.round((x + (random() - 0.5) * 0.3) / BRICK) * BRICK + (i % 2) * BRICK * 0.5, y + i, wide * BRICK);
    }
  }
  for (let n = 0; n < (b - a) * 3; n++) brick(Math.round((a + random() * (b - a)) / BRICK) * BRICK, Math.floor(random() ** 1.6 * 34), BRICK, random() < 0.5 ? BARE : "brick #a99b7e");
  return count;
}

/** Steps that go up towards +z from [x, y, z], `count` of them, worn in the middle. Returns the slope's end. */
function flight(to: T.Object3D, [x, y, z]: Vec3, count: number, rise: number, tread: number, wide: number) {
  for (let i = 0; i < count; i++) {
    const [low, front] = [y + i * rise, z + i * tread];
    block(to, [wide, rise, 0.03], "wood #54392a", [x, low + rise / 2 - 0.02, front + 0.03]);
    for (const [from, till, color] of [[-0.5, -0.3, "#7d573a"], [-0.3, 0.3, "#a58058"], [0.3, 0.5, "#7d573a"]] as const)
      box(to, [(till - from) * wide, 0.04, tread + 0.045], `wood ${color}`, [x + ((from + till) / 2) * wide, low + rise - 0.02, front + tread / 2], 0.012);
  }
}

/** Soft darkness round everything that stands on the floor: a picture over floor and rugs. `surfaced` only knows that of the school. */
async function groundShade(to: T.Object3D, standing: T.Mesh[], corner = 0) {
  const cell = 0.06;
  const [wide, deep] = [Math.round((x1 - x0) / cell), Math.round((z1 - z0) / cell)];
  const [touch, over] = [new Float32Array(wide * deep), new Float32Array(wide * deep)];
  const p = [0, 1, 2].map(() => new T.Vector3());
  for (const mesh of standing) {
    mesh.updateWorldMatrix(true, false);
    const { index, attributes } = mesh.geometry;
    const count = index ? index.count : (attributes.position?.count ?? 0);
    for (let i = 0; i < count; i += 3) {
      if (i % 1500 === 0) await breathe();
      for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(attributes.position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld);
      const low = Math.max(0, Math.min(p[0].y, p[1].y, p[2].y));
      // The walls themselves would leave a black line where they are cut away
      if (low > 1.2 || p.every(({ x, z }) => x < x0 + 0.05 || x > EAST - 0.05 || Math.abs(z) > z1 - 0.05)) continue;
      const [ax, ay, bx, by, cx, cy] = p.flatMap(({ x, z }) => [(x - x0) / cell - 0.5, (z - z0) / cell - 0.5]);
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      const [t, o] = [Math.exp(-low * 16), Math.exp(-low * 2)];
      for (let v = Math.max(0, Math.floor(Math.min(ay, by, cy))); v <= Math.min(deep - 1, Math.ceil(Math.max(ay, by, cy))); v++)
        for (let u = Math.max(0, Math.floor(Math.min(ax, bx, cx))); u <= Math.min(wide - 1, Math.ceil(Math.max(ax, bx, cx))); u++) {
          const k = area && ((cx - bx) * (v - by) - (cy - by) * (u - bx)) / area;
          const l = area && ((ax - cx) * (v - cy) - (ay - cy) * (u - cx)) / area;
          if (area && Math.min(k, l, 1 - k - l) < -0.35) continue;
          const at = v * wide + u;
          touch[at] = Math.max(touch[at], t);
          over[at] = Math.max(over[at], o);
        }
    }
  }
  const blur = (map: Float32Array, r: number) => {
    const row = new Float32Array(Math.max(wide, deep) + 2 * r + 1); // nothing on both sides
    for (const [lines, step, long, next] of [[deep, 1, wide, wide], [wide, wide, deep, 1], [deep, 1, wide, wide], [wide, wide, deep, 1]])
      for (let line = 0; line < lines; line++) {
        row.fill(0);
        for (let i = 0; i < long; i++) row[i + r + 1] = map[line * next + i * step];
        let sum = 0;
        for (let i = -r; i < long; i++) {
          sum += row[i + 2 * r + 1] - row[Math.max(0, i)];
          if (i >= 0) map[line * next + i * step] = sum / (2 * r + 1);
        }
      }
  };
  await breathe();
  blur(touch, 1);
  await breathe();
  blur(over, 4);
  await breathe();
  const pixels = new Uint8Array(wide * deep * 4);
  for (let i = 0; i < wide * deep; i++) {
    const [x, z] = [x0 + ((i % wide) + 0.5) * cell, z0 + (Math.floor(i / wide) + 0.5) * cell];
    const wall = Math.min(x - x0, z - z0, z1 - z, Math.abs(z - ARCH.z) > ARCH.wide / 2 ? Math.max(0, EAST - x) : 9);
    pixels[i * 4 + 1] = 255 * (1 - (1 - 0.55 * touch[i]) * (1 - 0.5 * over[i]) * (1 - corner * near(wall, 0.35)));
  }
  const map = new T.DataTexture(pixels, wide, deep);
  Object.assign(map, { magFilter: T.LinearFilter, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true });
  const geometry = new T.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2);
  const { uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  const mesh = add(to, geometry, new T.MeshBasicMaterial({ color: "#0c0706", alphaMap: map, transparent: true, depthWrite: false }), [MIDDLE, 0.021, 0]);
  mesh.castShadow = mesh.receiveShadow = false;
  return mesh;
}

/** The sheet with everything printed, and what shines. All on one wall is one mesh in the end (see `join`). */
function openSheet() {
  const art = new T.TextureLoader().load(file(`/textures/basement-art${matchMedia("(pointer: coarse)").matches ? "-small" : ""}.webp`));
  Object.assign(art, { flipY: false, colorSpace: T.SRGBColorSpace, anisotropy: 4 });
  const ink = new T.MeshStandardMaterial({ map: art, roughness: 0.8, side: T.DoubleSide });
  const lit = new T.MeshBasicMaterial({ map: art, toneMapped: false });
  /** Puts a picture on a shape whose uv run from 0 to 1, or on a sheet this wide. */
  function show(to: T.Object3D, name: Art, shape: T.BufferGeometry | number, at: Vec3, paint: T.Material = ink) {
    const [x, y, w, h] = ART[name];
    const geometry = typeof shape === "number" ? new T.PlaneGeometry(shape, (shape * h) / w) : shape;
    const { uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / SHEET[0], (y + (1 - uv.getY(i)) * h) / SHEET[1]);
    return add(to, geometry, paint, at);
  }
  /** Something printed that lies on a table. */
  const lay = (to: T.Object3D, name: Art, wide: number, at: Vec3, turn: number) => show(to, name, wide, at).rotation.set(-Math.PI / 2, 0, turn);
  /** A poster that somebody taped to the wall. */
  function taped(to: T.Object3D, name: Art, wide: number, [x, y]: [number, number], tilt = 0) {
    const p = group(to, [x, y, 0.008]);
    p.rotation.z = tilt;
    show(p, name, wide, [0, 0, 0]);
    const [, , w, h] = ART[name];
    for (const s of [-1, 1]) block(p, [0.07, 0.025, 0.001], "paper #d8c79a", [s * (wide / 2 - 0.01), (wide * h) / w / 2 - 0.01, 0.002]).rotation.z = s * -0.7;
  }
  function framed(to: T.Object3D, name: Art, wide: number, [x, y]: [number, number], paint: string) {
    const [, , w, h] = ART[name];
    box(to, [wide + 0.07, (wide * h) / w + 0.07, 0.03], paint, [x, y, 0.017], 0.008);
    show(to, name, wide, [x, y, 0.0335]);
  }
  /** An enamel plate with four screws. */
  function plate(to: T.Object3D, name: Art, wide: number, [x, y]: [number, number]) {
    const high = (wide * ART[name][3]) / ART[name][2];
    box(to, [wide + 0.012, high + 0.012, 0.012], "gloss #1f355c", [x, y, 0.012], 0.004);
    show(to, name, wide, [x, y, 0.0188]);
    for (const [s, t] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) ball(to, 0.009, "metal #9a9488", [x + s * (wide / 2 - 0.045), y + t * (high / 2 - 0.045), 0.02]);
  }
  return { ink, lit, show, lay, taped, framed, plate };
}

/** The front of an old tube, a little round. */
function bulged(wide: number, high: number, out: number) {
  const geometry = new T.PlaneGeometry(wide, high, 6, 6);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) position.setZ(i, out * (1 - ((2 * position.getX(i)) / wide) ** 2) * (1 - ((2 * position.getY(i)) / high) ** 2));
  return geometry;
}

/** Makes one mesh of all meshes below `root` with this material. */
function join(root: T.Object3D, paint: T.Material) {
  root.updateWorldMatrix(true, true);
  const all: T.Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof T.Mesh && node.material === paint) all.push(node);
  });
  if (all.length < 2) return;
  const toRoot = root.matrixWorld.clone().invert();
  const shapes = all.map(({ geometry, matrixWorld }) => geometry.applyMatrix4(toRoot.clone().multiply(matrixWorld)));
  for (const mesh of all) mesh.removeFromParent();
  add(root, mergeGeometries(shapes), paint, [0, 0, 0]);
}

/** The basement at its place in the world. Call after loadProps(["basement"]). */
export async function createBasement(stage: Stage, font: string) {
  const root = new T.Group();
  root.name = "basement";
  const paint = surfaced();
  const { ink, lit, show, lay, taped, framed, plate } = openSheet();
  const bulbs = new T.MeshBasicMaterial({ color: "#ffd9a0", toneMapped: false });
  const solids: Solid[] = [];
  const solid = (...all: T.Object3D[]) => solids.push(...all.map(footprint));
  // x runs along each wall, y up, z into the room
  const wall = (x: number, z: number, turn: number) => group(root, [x, 0, z], turn);
  const [north, south, west, east] = [wall(MIDDLE, z0, 0), wall(MIDDLE, z1, Math.PI), wall(x0, 0, Math.PI / 2), wall(EAST, 0, -Math.PI / 2)];
  const things = group(root, [0, 0, 0]);
  const rugs = group(root, [0, 0, 0]);
  const above = group(root, [0, 0, 0]);
  const stairs = group(root, [0, 0, 0]);
  const lights = group(above, [0, 0, 0]);

  /* ---------- floor and walls ---------- */
  const floor = group(root, [0, 0, 0]);
  sheet(floor, "concrete #978c7c", [56, 40], (u, v) => [x0 + u * (x1 - x0), 0, z1 - v * (z1 - z0)]);
  sheet(floor, "soil #3a2f28", [10, 8], (u, v) => [x0 - 3 + u * (x1 - x0 + 3), -0.02, z1 + 3 - v * (z1 - z0 + 6)]);
  const ground = await mergeGently(floor, paint);
  ground.castShadow = false;
  tone(ground, ground.geometry.attributes.position.count, ({ x, y, z }, c) => {
    if (y < -0.01) return void c.multiplyScalar(Math.max(0, 1 - Math.max(x0 - x, Math.abs(z) - z1) / 1.6));
    const path = Math.exp(-(((z - 0.9) / 0.9) ** 2)) * T.MathUtils.smoothstep(x, x0 + 1, x0 + 3);
    c.multiplyScalar(0.84 + 0.2 * path);
    for (const [sx, sz, r, g, b] of SHINE) {
      const k = Math.exp(-(((x - sx) / 0.55) ** 2) - ((z - sz) / 0.8) ** 2);
      c.setRGB(c.r * (1 + r * k), c.g * (1 + g * k), c.b * (1 + b * k));
    }
  });

  await breathe();

  const half = (x1 - x0) / 2;
  const [arch, end] = [ARCH.wide / 2, z1];
  const counts = [painted(north, [-half, half], 11), painted(south, [-half, half], 23), painted(west, [-end, end], 37), painted(east, [-end, ARCH.z - arch], 41) + painted(east, [ARCH.z + arch, end], 59)];
  sheet(east, UPPER, [18, 3], (u, v) => {
    const at = (u - 0.5) * ARCH.wide;
    return [ARCH.z + at, T.MathUtils.lerp(archAt(at), TALL, v), 0];
  });
  // Its other side belongs to the station: glazed tiles
  for (const [a, b] of [[-end, ARCH.z - arch], [ARCH.z + arch, end]]) sheet(east, "ceramic #e2d9c0", [6, 6], (u, v) => [b + (a - b) * u, v * TALL, -THICK]);
  sheet(east, "ceramic #e2d9c0", [18, 1], (u, v) => {
    const at = (0.5 - u) * ARCH.wide;
    return [ARCH.z + at, T.MathUtils.lerp(archAt(at), TALL, v), -THICK];
  });
  for (const [w, long] of [[north, half * 2 + 0.6], [south, half * 2 + 0.6], [west, end * 2], [east, end * 2]] as const) block(w, [long, 0.1, 0.3], "concrete #5d564c", [0, TALL + 0.03, -0.15]);

  // The arch: a ring of stones, their joints towards the middle
  const stones = 21;
  for (let i = 0; i < stones; i++) {
    const at = ((i + 0.5) / stones - 0.5) * (ARCH.wide + 0.08);
    const lean = -at / 4.4;
    const stone = group(east, [ARCH.z + at, archAt(Math.min(arch, Math.abs(at))), -THICK / 2]);
    stone.rotation.z = lean;
    box(stone, [ARCH.wide / stones - 0.004, i === (stones - 1) / 2 ? 0.36 : 0.27, THICK + 0.07], `stone ${["#b5a88f", "#a89b83", "#bdb199"][(i * 7) % 3]}`, [0, 0.1, 0], 0.014);
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) box(east, [i % 2 ? 0.24 : 0.34, 0.305, THICK + 0.07], `stone ${["#b5a88f", "#a89b83", "#bdb199"][(i * 5 + s + 1) % 3]}`, [ARCH.z + s * (arch + (i % 2 ? 0.1 : 0.15)), 0.155 + i * 0.31, -THICK / 2], 0.014);

  /* ---------- the ceiling: brick vaults between iron beams ---------- */
  const beams = [301.9, 304.3, 306.7, 309.1, 311.5];
  const edges = [x0 - OVER, x0 - OVER / 2, x0, ...beams, EAST];
  const hole = { x0: FOOT.x - 0.64, x1: FOOT.x + 0.64, z0: FOOT.z + 1.05 }; // over the stairs
  /** A piece of the vault between two beams, from `left` on. */
  const vault = (to: T.Object3D, bay: number, from: number, till: number, left = edges[bay]) => {
    const [a, b] = [edges[bay], edges[bay + 1]];
    return sheet(to, "brick #c9bc9f", [12, Math.max(1, Math.round((till - from) / 0.5))], (u, v) => {
      const x = left + (b - left) * u;
      return [x, TALL - 0.24 * (((x - a) / (b - a)) * 2 - 1) ** 2, from + (till - from) * v];
    });
  };
  let vaulted = 0;
  for (let bay = 0; bay < edges.length - 1; bay++)
    if (bay === 3) vaulted += vault(above, bay, z0 - OVER, hole.z0) + vault(above, bay, z1, z1 + OVER) + vault(above, bay, hole.z0, z1, hole.x1);
    else vaulted += vault(above, bay, z0 - OVER, z1 + OVER);
  for (const x of [x0 - OVER / 2, x0, ...beams]) {
    const long = z1 - z0 + 2 * OVER;
    box(above, [0.15, 0.022, long], RUSTY, [x, LOW + 0.011, 0], 0.006);
    block(above, [0.026, 0.26, long], RUSTY, [x, LOW + 0.14, 0]);
  }
  // The well of the stairs, with the light of the lounge at its top. It goes with the ceiling, or it would stand in the way of who looks in from above
  const FRAME = "wood #5a3d2c";
  box(above, [2.36, 0.26, 0.12], FRAME, [303.1, LOW + 0.14, hole.z0], 0.014);
  box(above, [0.1, 0.3, z1 - hole.z0], FRAME, [hole.x1, LOW + 0.14, (hole.z0 + z1) / 2], 0.014);
  const well = (x: number, z: number, turn: number, long: number) => add(above, new T.PlaneGeometry(long, 0.95), "wall #cbbd9f", [x, LOW + 0.72, z]).rotation.set(0, turn, 0);
  well(hole.x0, (hole.z0 + z1) / 2, Math.PI / 2, z1 - hole.z0);
  well(hole.x1, (hole.z0 + z1) / 2, -Math.PI / 2, z1 - hole.z0);
  well(FOOT.x, z1, Math.PI, 1.28);
  well(FOOT.x, hole.z0, 0, 1.28);
  add(above, new T.PlaneGeometry(1.28, z1 - hole.z0).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: "#c98f55" }), [FOOT.x, LOW + 1.19, (hole.z0 + z1) / 2]);
  for (const [x, z] of [[304.3, 1.95], [309.1, 1.95]]) {
    const post = group(root, [x, 0, z]);
    rod(post, 0.075, LOW - 0.12, "gloss #3b4f48", [0, LOW / 2, 0], 0.062);
    rod(post, 0.14, 0.06, "gloss #3b4f48", [0, 0.03, 0], 0.12);
    rod(post, 0.1, 0.05, "gloss #3b4f48", [0, 0.09, 0], 0.08);
    rod(post, 0.07, 0.06, "gloss #3b4f48", [0, LOW - 0.08, 0], 0.11);
    box(post, [0.26, 0.05, 0.3], "gloss #3b4f48", [0, LOW - 0.025, 0], 0.01);
    solids.push({ x0: x - 0.12, x1: x + 0.12, z0: z - 0.12, z1: z + 0.12 });
    post.name = "post";
  }

  /* ---------- the stairs up to the lounge ---------- */
  const [first, steps] = [FOOT.z + 0.5, 13];
  const tread = (z1 - first) / steps;
  const rise = 0.93 * tread; // as steep as under.ts takes you up
  flight(stairs, [FOOT.x, 0, first], steps, rise, tread, 1.06);
  for (const s of [-1, 1]) {
    const side = new T.Shape([[first, 0], ...(s > 0 ? [[HOLE.z0, 0], [HOLE.z0, HOLE.high], [HOLE.z1, HOLE.high], [HOLE.z1, 0]] : []), [z1, 0], [z1, (steps - 1) * rise], [first, 0.02]].map(([z, y]) => new T.Vector2(-z, y)));
    const board = add(stairs, new T.ShapeGeometry(side), "planks #6d4f3a", [FOOT.x + s * 0.55, 0, 0]);
    board.rotation.y = Math.PI / 2;
    if (s < 0) {
      board.geometry.scale(-1, 1, 1);
      board.geometry.index!.array.reverse();
      board.rotation.y = -Math.PI / 2;
    }
    const slope = Math.atan2(rise, tread);
    const long = Math.hypot(steps * rise, z1 - first);
    box(stairs, [0.05, 0.3, long], "wood #5a3d2c", [FOOT.x + s * 0.565, (steps * rise) / 2 + 0.02, (first + z1) / 2], 0.01).rotation.x = -slope;
  }
  createHatch(stairs, paint);
  solids.push({ x0: FOOT.x - 0.6, x1: FOOT.x + 0.6, z0: first, z1 });

  /* ---------- the sofa corner: a carpet from an attic, two sofas, and a table of pallets ---------- */
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const quarter = new T.PlaneGeometry(1.7, 1.2).rotateX(-Math.PI / 2);
    if (sx !== sz) quarter.index!.array.reverse(); // mirrored once, so its front would be below
    show(rugs, "carpet", quarter, [302.55 + sx * 0.85, 0.012, -2.75 + sz * 0.6]).scale.set(-sx, 1, -sz);
  }
  solid(prop(things, "basement/sofa", [301.75, 0, -4.55], 0, [1, 0.92, 1]), prop(things, "basement/cord-sofa", [300.53, 0, -2.7], Math.PI / 2));
  prop(things, "lounge/cushion", [300.42, 0.45, -1.98], 1.9, 1, "#6f9a94");
  for (const { x, z, turn, pose } of SEATS.basement) if (pose === "Beanbag") {
    prop(things, "lounge/beanbag", [x - Math.sin(turn) * 0.1, 0, z - Math.cos(turn) * 0.1], turn, 1, x > 303 ? "#5d7f86" : "#c98a3e");
    const [cx, cz] = [x - Math.sin(turn) * 0.15, z - Math.cos(turn) * 0.15];
    solids.push({ x0: cx - 0.45, x1: cx + 0.45, z0: cz - 0.45, z1: cz + 0.45 });
  }
  const speaker = prop(things, "basement/speaker", [300.33, 0, -4.62], Math.PI / 4);
  prop(things, "basement/lantern", [300.33, 0.86, -4.62], 0.5);
  solid(speaker);

  const table = group(things, [302.68, 0, -2.72], 0.03);
  for (const [i, turn] of [0, Math.PI].entries()) prop(table, "basement/pallet", [0, 0.083 + i * 0.144, 0], turn);
  for (const x of [-0.5, 0.5]) for (const z of [-0.32, 0.32]) prop(table, "basement/caster", [x, 0, z], x * 3 + z * 5);
  solid(table);
  const TOP = 0.372;
  box(table, [0.4, 0.03, 0.4], "card #b5905f", [-0.3, TOP + 0.015, -0.12], 0.004).rotation.y = 0.2;
  lay(table, "pizza", 0.37, [-0.3, TOP + 0.032, -0.12], 0.2);
  prop(table, "basement/popcorn", [0.12, TOP, -0.2]);
  for (const [x, z, color] of [[0.36, -0.26, "#c0392b"], [0.45, -0.17, "#3f7a4d"], [-0.02, 0.16, "#e08a2e"], [-0.5, 0.26, "#c0392b"]] as const) prop(table, "basement/can", [x, TOP, z], x * 9, 1, color);
  const spilt = prop(table, "basement/can", [0.52, TOP + 0.033, 0.27], 0, 1, "#2f6f9a");
  spilt.rotation.set(Math.PI / 2, 0, 1);
  show(table, "crisps-a", bulged(0.17, 0.24, 0.045), [-0.16, TOP + 0.004, 0.24]).rotation.set(-Math.PI / 2, 0, 0.7);
  lay(table, "comic", 0.17, [0.3, TOP + 0.003, 0.2], 0.4);
  for (const [i, name] of (["card-back", "card-k", "card-back", "card-a"] as const).entries()) lay(table, name, 0.06, [0.14 + i * 0.032, TOP + 0.002 + i * 0.0006, 0.06 - i * i * 0.006], -0.25 - i * 0.16);
  prop(table, "basement/controller", [-0.4, TOP, 0.2], 2.7);
  prop(rugs, "basement/controller", [303.2, 0.02, -2.2], -1.1, 1, "#8f9aa6");

  // The television, its console, and a lead that somebody will trip over
  const tv = group(north, [304.75 - MIDDLE, 0, 0.62], -0.72);
  solid(prop(tv, "basement/console-tv", [0, 0, 0]));
  const picture = [0, 1].map(() => group(north, [0, 0, 0]));
  for (const [i, on] of picture.entries()) {
    const face = group(on, [304.75 - MIDDLE, 0, 0.62], -0.72);
    show(face, `tv-${i as 0 | 1}`, bulged(0.575, 0.46, 0.012), [-0.14, 0.45, 0.2135], lit);
  }
  group(north, [OLD_TV.x - MIDDLE, OLD_TV.y, OLD_TV.z - z0], OLD_TV.turn).name = "old-tv"; // for what is on, see tv.ts
  prop(things, "basement/console", [303.92, 0.02, -3.62], -0.9);
  const lead = (points: Vec3[], color = "#262226") => add(things, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), points.length * 6, 0.006, 5), `rubber ${color}`, [0, 0, 0]);
  lead([[303.9, 0.05, -3.55], [303.7, 0.025, -3.2], [303.95, 0.025, -2.7], [303.45, 0.025, -2.45], [303.2, 0.04, -2.25]]);
  lead([[303.8, 0.05, -3.6], [303.3, 0.025, -3.35], [303.42, 0.025, -2.6], [303.31, 0.1, -2.47], [303.18, TOP + 0.01, -2.52], [302.93, TOP + 0.01, -2.32], [302.38, TOP + 0.02, -2.54]]);
  lead([[304.0, 0.05, -3.7], [304.5, 0.025, -3.75], [304.9, 0.025, -4.3], [305.4, 0.025, -4.8], [305.5, 0.3, -4.97]]);

  /* ---------- the north wall ---------- */
  const flag = new T.PlaneGeometry(2.3, 0.84, 24, 6);
  const { position: cloth } = flag.attributes;
  for (let i = 0; i < cloth.count; i++) {
    const [x, y] = [cloth.getX(i), cloth.getY(i)];
    const down = 0.42 - y;
    cloth.setXYZ(i, x * (1 - 0.02 * down), y - 0.07 * (1 - (x / 1.15) ** 2) * (1 - down * 0.4), 0.03 + 0.022 * Math.sin(x * 9 + down * 2) * (0.4 + down));
  }
  flag.computeVertexNormals();
  show(north, "banner", flag, [301.75 - MIDDLE, 1.93, 0.01]);
  for (const s of [-1, 1]) rod(north, 0.02, 0.03, "metal #b08a45", [301.75 - MIDDLE + s * 1.13, 2.33, 0.03]).rotation.x = Math.PI / 2;
  taped(north, "disco", 0.5, [303.55 - MIDDLE, 1.72], 0.03);
  taped(north, "wanted", 0.42, [305.75 - MIDDLE, 1.66], -0.04);
  taped(north, "chess", 0.48, [304.65 - MIDDLE, 1.6], -0.015);
  plate(north, "underground", 1.75, [304.65 - MIDDLE, 2.32]);
  framed(north, "score", 1.36, [HOCKEY.x - MIDDLE, 1.75], "wood #7a4f30");
  box(north, [1.36, 0.02, 0.06], "wood #7a4f30", [HOCKEY.x - MIDDLE, 1.265, 0.04], 0.004);
  for (const [i, color] of ["#f0e9d8", "#e3a88e", "#9fd0c4"].entries()) rod(north, 0.006, 0.07, `paint ${color}`, [HOCKEY.x - MIDDLE - 0.4 + i * 0.12, 1.281, 0.045]).rotation.z = Math.PI / 2;
  for (const i of [0, 1, 2, 3] as const) taped(north, `photo-${i}`, 0.17, [308.35 - MIDDLE + (i % 2) * 0.23, 1.86 - Math.floor(i / 2) * 0.27 - (i % 2) * 0.04], [0.06, -0.05, -0.03, 0.08][i]);

  // Three machines, which play the games of arcade-panel.tsx, and a jukebox
  const side = new T.Shape([[0.055, 0], [0.055, 1.88], [0.835, 1.88], [0.765, 1.63], [0.475, 1.52], [0.615, 1.06], [0.905, 0.965], [0.925, 0.93], [0.915, 0.86], [0.745, 0.72], [0.745, 0]].map(([z, y]) => new T.Vector2((z - 0.055) / 0.87, y / 1.88)));
  for (const [i, game] of (["snake", "twos", "mines"] as const).entries()) {
    const at: Vec3 = [ARCADE.x + (i - 1) * 0.86 - MIDDLE, 0, 0.47];
    const cabinet = prop(north, "basement/cabinet", at);
    solid(cabinet);
    const front = group(north, at);
    show(front, `${game}-sign`, new T.PlaneGeometry(0.66, 0.24), [0, 1.754, 0.3], lit).rotation.x = 0.272;
    for (const [k, on] of picture.entries()) show(group(on, at), `${game}-${k as 0 | 1}`, bulged(0.59, 0.45, 0.014), [0, 1.288, 0.018], lit).rotation.x = -0.297;
    if (i !== 1) {
      const art = show(front, i ? "side-b" : "side-a", new T.ShapeGeometry(side), [i ? 0.3715 : -0.3715, 0, -0.435]);
      art.rotation.y = -Math.PI / 2;
      art.scale.set(0.87, 1.88, 1);
    }
  }
  const jukebox: Vec3 = [309.25 - MIDDLE, 0, 0.36];
  solid(prop(north, "basement/jukebox", jukebox));
  const glass = [[0.361, 0.1], [0.361, 0.955], ...Array.from({ length: 19 }, (_, i) => [0.361 * Math.cos((i / 18) * Math.PI), 0.955 + 0.465 * Math.sin((i / 18) * Math.PI)]), [-0.361, 0.955], [-0.361, 0.1]];
  const shine = show(group(north, jukebox), "jukebox", new T.ShapeGeometry(new T.Shape(glass.map(([x, y]) => new T.Vector2(x / 0.722 + 0.5, (y - 0.1) / 1.32)))), [-0.361, 0.1, 0.2315], lit);
  shine.scale.set(0.722, 1.32, 1);

  /* ---------- air hockey ---------- */
  solid(prop(things, "basement/hockey", [HOCKEY.x, 0, HOCKEY.z]));
  show(things, "field", new T.PlaneGeometry(HOCKEY.wide, HOCKEY.long).rotateX(-Math.PI / 2), [HOCKEY.x, HOCKEY.y + 0.0008, HOCKEY.z]);

  /* ---------- the south wall: drinks, a sofa of pallets, table football, and the boiler that was here first ---------- */
  const cooler: Vec3 = [MIDDLE - 305.2, 0, 0.4];
  solid(prop(south, "basement/cooler", cooler));
  const door = group(south, cooler);
  show(door, "cooler", new T.PlaneGeometry(0.6, 1.25), [0, 0.92, 0.259], lit);
  show(door, "cooler-sign", 0.66, [0, 1.75, 0.304], lit);
  const pallets = group(things, [DRUM.x, 0, 4.56]);
  for (const x of [-0.605, 0.605]) {
    prop(pallets, "basement/pallet", [x, 0.083, 0]);
    prop(pallets, "basement/mattress", [x, 0.225, 0], x > 0 ? Math.PI : 0);
    for (const s of [-1, 1]) for (const z of [-0.3, 0.3]) prop(pallets, "basement/caster", [x + s * 0.5, 0, z], s + z * 7);
  }
  for (const [i, color] of ["#c98a3e", "#a8503a", "#d8ccb0", "#4f6f58"].entries()) prop(pallets, "basement/back-cushion", [-0.9 + i * 0.6, 0.37, 0.27], Math.PI + [0.05, -0.08, 0.06, -0.12][i], 1, color).rotation.x = -0.24;
  solid(pallets);

  const drum = group(things, [DRUM.x, 0, DRUM.z]);
  solid(prop(drum, "basement/drum", [0, 0, 0]));
  prop(drum, "basement/board-game", [0.05, 0.735, 0.02], 0.3);
  lay(drum, "board", 0.42, [0.018, 0.7446, 0.02], 0.3);
  lay(drum, "cover", 0.2, [-0.3, 0.7685, -0.2], 0.7);
  box(drum, [0.21, 0.03, 0.21], "card #c08f3c", [-0.3, 0.7525, -0.2], 0.003).rotation.y = 0.7;
  prop(drum, "basement/can", [-0.33, 0.735, 0.14], 1, 1, "#3f7a4d");
  prop(drum, "basement/can", [0.36, 0.735, -0.16], 2, 1, "#c0392b");
  show(drum, "crisps-b", bulged(0.17, 0.24, 0.045), [0.12, 0.737, -0.33]).rotation.set(-Math.PI / 2, 0, -0.5);
  // The chairs match as little as everything else
  for (const [i, { x, z, turn }] of SEATS.basement.filter(({ pose }) => pose === "Desk").entries())
    solid(prop(things, i ? "lounge/chair" : "school/chair", [x + Math.sin(turn) * 0.05, 0, z], turn));
  rug(rugs, 1.45, "carpet #77503a", [DRUM.x, 0.01, DRUM.z + 0.1]);
  rug(rugs, 1.2, "carpet #a58a5c", [DRUM.x, 0.013, DRUM.z + 0.1]);
  rug(rugs, 1.0, "carpet #59675a", [DRUM.x, 0.016, DRUM.z + 0.1]);

  solid(prop(things, "basement/football", [311.35, 0, 3.7]));

  const boiler: Vec3 = [MIDDLE - 300.95, 0, 0.62];
  solid(prop(south, "basement/boiler", boiler));
  show(group(south, boiler), "dial", new T.PlaneGeometry(0.17, 0.11), [-0.03, 0.47, 0.4295], lit);
  solid(prop(west, "basement/rack", [-0.55, 0, 0.27]));
  const shelf = group(west, [-0.55, 0, 0.27]);
  for (const [i, color] of ["#22304a", "#4a2b3e", "#3f5a48", "#d49a35", "#2f5f73", "#8a332b"].entries()) box(shelf, [0.4, 0.05, 0.3], `card ${color}`, [-0.18, 0.946 + i * 0.05, 0], 0.003);
  show(shelf, "boxes", new T.PlaneGeometry(0.396, 0.3), [-0.18, 1.071, 0.1515]);
  prop(shelf, "basement/crate", [0.12, 0.43, 0], 0.05);
  prop(shelf, "basement/toolbox", [-0.22, 1.41, 0], 0.15);
  prop(shelf, "school/football", [0.2, 1.41, 0.02]);
  prop(shelf, "lounge/boombox", [0.2, 0.92, 0.02], -0.1);

  /* ---------- the way to the trains ---------- */
  plate(east, "underground", 1.75, [-3.72, 2.3]);
  framed(east, "line", 1.5, [-3.72, 1.62], "gloss #2b2a2d");
  taped(east, "rules", 0.42, [3.05, 1.72], 0.04);
  prop(east, "basement/phone", [3.75, 1.62, 0]);
  prop(east, "basement/power-box", [4.45, 1.7, 0]);
  for (const s of [-1, 1]) {
    prop(east, "basement/wall-lamp", [s * (ARCH.wide / 2 + 0.36), 2.02, 0], 0, 0.8);
    ball(east, 0.05, bulbs, [s * (ARCH.wide / 2 + 0.36), 2.02, 0.062], [1.1, 1.95, 1.05]);
    prop(east, "basement/wall-lamp", [s * (ARCH.wide / 2 + 0.5), 2.3, -THICK], Math.PI);
    ball(east, 0.062, bulbs, [s * (ARCH.wide / 2 + 0.5), 2.3, -THICK - 0.078], [1.1, 1.95, 1.05]);
  }
  solid(prop(things, "basement/cone", [313.1, 0, -2.45], 0.3), prop(things, "basement/cone", [312.95, 0, 2.55], 1));
  // Paint on the floor: the line you follow from the stairs, and the edge where the platform begins
  const stripe = (paint: string, corners: [number, number][]) => {
    const shape = new T.ShapeGeometry(new T.Shape(corners.map(([x, z]) => new T.Vector2(x, -z)))).rotateX(-Math.PI / 2);
    add(rugs, shape, paint, [0, 0.005, 0]);
  };
  for (let x = 303.4; x < 312.6; x += 1.15) {
    const arrow = Math.round((x - 303.4) / 1.15) % 3 === 2;
    stripe("chipped #c9a23a", arrow ? [[x, 0.62], [x + 0.2, 0.62], [x + 0.5, 0.95], [x + 0.2, 1.28], [x, 1.28], [x + 0.3, 0.95]] : [[x, 0.89], [x + 0.85, 0.89], [x + 0.85, 1.01], [x, 1.01]]);
  }
  for (let i = 0; i < 23; i++) {
    const z = ARCH.z - ARCH.wide / 2 + i * 0.2;
    stripe(i % 2 ? "chipped #26241f" : "chipped #d0a531", [[EAST - 0.3, z], [EAST - 0.02, z + 0.1], [EAST - 0.02, Math.min(z + 0.3, ARCH.z + ARCH.wide / 2)], [EAST - 0.3, z + 0.2]]);
  }

  // Joints between the slabs, and ink: something went into the tunnel, and it was in a hurry
  for (const x of [302.8, 305.6, 308.4, 311.2]) stripe("soil #453a30", [[x, z0], [x + 0.014, z0], [x + 0.014, z1], [x, z1]]);
  for (const z of [-1.7, 1.65]) stripe("soil #453a30", [[x0, z], [EAST, z], [EAST, z + 0.014], [x0, z + 0.014]]);
  const random = seeded(77);
  const blot = (x: number, z: number, r: number, long = 1, turn = 0) =>
    stripe("gloss #0b0910", Array.from({ length: 26 }, (_, i) => {
      const [a, far] = [(i / 26) * Math.PI * 2, r * (0.86 + 0.28 * random())];
      const [u, v] = [Math.cos(a) * far * long, Math.sin(a) * far];
      return [x + u * Math.cos(turn) - v * Math.sin(turn), z + u * Math.sin(turn) + v * Math.cos(turn)];
    }));
  blot(309.9, 2.45, 0.3, 1.25);
  for (let i = 0; i < 6; i++) {
    const [x, z] = [310.5 + i * 0.62, 2.0 - i * 0.24 + (i % 2 ? 0.17 : -0.17)];
    blot(x, z, 0.085, 1.5, -0.36);
    for (const toe of [-0.55, 0, 0.55]) blot(x + Math.cos(toe - 0.36) * 0.17, z + Math.sin(toe - 0.36) * 0.17, 0.028, 1.7, toe - 0.36);
    blot(x + (random() - 0.5) * 0.6, z + (random() - 0.5) * 0.5, 0.012 + random() * 0.02);
  }

  /* ---------- pipes and light ---------- */
  const pipe = (to: T.Object3D, r: number, paint: string, points: Vec3[]) => {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]].map((p) => new T.Vector3(...p));
      rod(to, r, a.distanceTo(b), paint, a.clone().lerp(b, 0.5).toArray() as Vec3).quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      if (i > 1) ball(to, r * 1.35, paint, points[i - 1]);
    }
  };
  const COPPER = "metal #a5714c";
  pipe(north, 0.045, COPPER, [[-half - 0.2, 2.8, 0.1], [309.95 - MIDDLE, 2.8, 0.1], [309.95 - MIDDLE, 0, 0.1]]);
  pipe(north, 0.03, "dull #6f7a72", [[-half - 0.2, 2.66, 0.08], [half + 0.2, 2.66, 0.08]]);
  pipe(west, 0.06, "chipped #59615a", [[-end - 0.2, 2.8, 0.12], [end + 0.2, 2.8, 0.12]]);
  pipe(west, 0.045, COPPER, [[-end - 0.2, 2.63, 0.1], [end + 0.2, 2.63, 0.1]]);
  pipe(south, 0.05, "chipped #59615a", [[-half - 0.2, 2.8, 0.12], [MIDDLE - FOOT.x - 0.8, 2.8, 0.12], [MIDDLE - FOOT.x - 0.8, 0, 0.12]]);
  pipe(east, 0.016, "dull #7c7f7a", [[4.45, 1.95, 0.04], [4.45, 2.86, 0.04], [-end - 0.2, 2.86, 0.04]]);
  /** What holds two pipes: a strap on the wall and a ring round each. */
  const clamp = (to: T.Object3D, x: number, rings: [r: number, y: number, z: number][]) => {
    block(to, [0.035, 0.26, 0.008], IRON, [x, 2.73, 0.004]);
    for (const [r, y, z] of rings) {
      rod(to, r + 0.008, 0.03, IRON, [x, y, z]).rotation.z = Math.PI / 2;
      block(to, [0.02, 0.014, z], IRON, [x, y, z / 2]);
    }
  };
  for (let x = -half + 0.7; x < half; x += 1.6) clamp(north, x, [[0.045, 2.8, 0.1], [0.03, 2.66, 0.08]].slice(x + MIDDLE > 309.9 ? 1 : 0) as [number, number, number][]);
  for (let x = -end + 0.6; x < end; x += 1.5) clamp(west, x, [[0.06, 2.8, 0.12], [0.045, 2.63, 0.1]]);

  /* ---------- more on the walls ---------- */
  await breathe();
  // The wheel says what the loser has to do
  const wheel = group(west, [2.75, 1.95, 0]);
  rod(wheel, 0.53, 0.04, "wood #7a4f30", [0, 0, 0.05]).rotation.x = Math.PI / 2;
  show(wheel, "wheel", new T.CircleGeometry(0.5, 40), [0, 0, 0.0715]).rotation.z = 0.2;
  for (let i = 0; i < 10; i++) rod(wheel, 0.008, 0.05, "metal #b08a45", [Math.cos(i * 0.628 + 0.514) * 0.51, Math.sin(i * 0.628 + 0.514) * 0.51, 0.09]).rotation.x = Math.PI / 2;
  ball(wheel, 0.05, "metal #b08a45", [0, 0, 0.075], [1, 1, 0.5]);
  add(wheel, new T.ConeGeometry(0.035, 0.13, 4), "gloss #a8332b", [0, 0.56, 0.1]).rotation.x = Math.PI;
  // Coats at the foot of the stairs
  box(west, [1.15, 0.1, 0.025], "wood #6b4530", [-2.3, 1.78, 0.013], 0.006);
  for (const [i, [name, y, z, size, tint]] of ([["lounge/coat", 0, 0.05, 1, "#4e5a55"], ["lounge/jacket", 0, 0.05, 1, "#a8503a"], ["lounge/backpack", -0.5, 0.17, 0.9, "#c08f3c"]] as const).entries()) {
    const x = -1.95 - i * 0.36;
    rod(west, 0.008, 0.07, "metal #9a9488", [x, 1.78, 0.055]).rotation.x = Math.PI / 2;
    prop(west, name, [x, 1.76 + y, z], 0, size, tint);
  }
  solids.push({ x0, x1: x0 + 0.24, z0: 1.65, z1: 2.9 }); // or you walk through the coats
  // Flags over the sofa of pallets
  const cord = (u: number) => new T.Vector3(MIDDLE - 306 - u * 3.9, 2.5 - 0.3 * (1 - (((u * 2) % 1) * 2 - 1) ** 2), 0.05);
  add(south, new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => cord(i / 24))), 48, 0.005, 4), "fabric #d8ccb0", [0, 0, 0]);
  for (let i = 0; i < 16; i++) {
    const [from, to] = [cord((i + 0.12) / 16), cord((i + 0.88) / 16)];
    const cut = new T.Shape([[from.x, from.y], [to.x, to.y], [(from.x + to.x) / 2, (from.y + to.y) / 2 - 0.24]].map(([x, y]) => new T.Vector2(x, y)));
    add(south, new T.ExtrudeGeometry(cut, { depth: 0.002, bevelEnabled: false }), `fabric ${["#a8503a", "#d8ccb0", "#2f6a6c", "#c08f3c", "#3f5a48"][i % 5]}`, [0, 0, 0.05]);
  }
  taped(south, "spin", 0.62, [MIDDLE - 311.5, 1.62], 0.02);
  // From the biology room. It came down for a day
  solid(prop(west, "school/skeleton", [0.75, 0, 0.5], -0.35));

  const lamps: Lamp[] = [
    { at: [303.15, 2.2, -2.5], strength: 15 }, { at: [HOCKEY.x, 2.2, HOCKEY.z], strength: 15 }, { at: [311.2, 2.1, -3.0], strength: 7, color: "#ffb48c" },
    { at: [309.3, 2.2, 3.1], strength: 17 }, { at: [x1 + 1.5, 2.5, ARCH.z], strength: 15 }, { at: [301.15, 2.2, 1.2], strength: 10 },
  ];
  for (const { at: [x, , z] } of lamps) {
    if (x > x1) continue; // the platform has two on the wall, over there
    prop(above, "basement/lamp", [x, 2.62, z]);
    rod(above, 0.006, 0.6, "rubber #1c1a1c", [x, 2.92, z]);
    ball(lights, 0.055, bulbs, [x, 2.42, z], [1, 1.2, 1]);
  }
  const cords: T.Vector3[] = [];
  for (let i = 0; i <= 32; i++) cords.push(new T.Vector3(x0 + 0.1 + ((EAST - x0 - 0.2) * i) / 32, LOW - 0.08 - 0.15 * Math.sin(((i % 6) / 6) * Math.PI), 1.95));
  const string = group(root, [0, 0, 0]);
  stringLights(string, cords, bulbs, 0.028);

  /* ---------- one mesh for each place that hides on its own ---------- */
  await breathe();
  for (const on of picture) join(on.removeFromParent(), lit); // they take turns, so they stay two
  for (const place of [north, south, west, east, things, rugs]) for (const sheet of [ink, lit]) join(place, sheet);
  north.add(...picture);
  const meshes = (place: T.Object3D) => place.children.filter((m): m is T.Mesh => m instanceof T.Mesh);
  for (const [i, w] of [north, south, west, east].entries()) {
    await breathe();
    const mesh = await mergeGently(w, paint);
    const [a, b] = i < 2 ? [-half, half] : [-end, end];
    tone(mesh, counts[i], ({ x, y }, c) => {
      const open = (1 - 0.42 * near(y, 0.22)) * (1 - 0.35 * near(TALL - y, 0.35)) * (1 - 0.4 * near(x - a, 0.4)) * (1 - 0.4 * near(b - x, 0.4));
      c.multiplyScalar(open);
    });
    await breathe();
    w.attach(await groundShade(root, meshes(w))); // it goes when what stands there goes
  }
  const shadeVault = (mesh: T.Mesh, count: number) =>
    tone(mesh, count, ({ x, z }, c) => {
      const beam = Math.min(...edges.map((e) => Math.abs(e - x)));
      const beyond = Math.max(0, x0 - x, Math.abs(z) - z1);
      c.multiplyScalar((1 - 0.5 * near(beam, 0.16)) * Math.max(0, 1 - beyond / OVER));
    });
  await breathe();
  shadeVault(await mergeGently(above, paint), vaulted);
  await mergeGently(stairs, paint);
  for (const post of root.children.filter((c) => c.name === "post")) await mergeGently(post, paint);
  await mergeGently(things, paint);
  await mergeGently(rugs, paint);
  await breathe();
  await groundShade(root, meshes(things), 0.5);
  await breathe();
  root.traverse((node) => {
    if (node instanceof T.Mesh) node.castShadow = false; // the lamps down here cast none
  });

  solids.push(
    { x0: x0 - 5, x1: x1, z0: z0 - 5, z1: z0 }, { x0: x0 - 5, x1: x1, z0: z1, z1: z1 + 5 }, { x0: x0 - 5, x1: x0, z0: z0 - 5, z1: z1 + 5 },
    { x0: EAST, x1, z0: z0, z1: ARCH.z - arch }, { x0: EAST, x1, z0: ARCH.z + arch, z1 },
  );
  const NEVER = Infinity; // only when it is right between
  const hides: Hide[] = [
    { whole: north, axis: "z", plane: z0, box: space([x0, x1], [-1, TALL], [z0 - 0.3, z0 + 0.1]) },
    { whole: south, axis: "z", plane: z1, box: space([x0, x1], [-1, TALL], [z1 - 0.1, z1 + 0.3]) },
    { whole: west, axis: "x", plane: x0, box: space([x0 - 0.3, x0 + 0.1], [-1, TALL], [z0, z1]) },
    { whole: east, axis: "x", plane: EAST, box: space([EAST - 0.1, x1 + 0.1], [-1, TALL], [z0, z1]) },
    { whole: above, axis: "y", plane: LOW - 0.05, box: space([x0, x1], [LOW - 0.05, TALL], [z0, z1]) },
    ...root.children.filter((c) => c.name === "post").map((whole): Hide => ({ whole, axis: "y", plane: NEVER, box: space([whole.position.x - 0.12, whole.position.x + 0.12], [0, LOW], [whole.position.z - 0.12, whole.position.z + 0.12]) })),
  ];

  return {
    group: root,
    solids,
    hides,
    lamps,
    /** Keeps the camera on your side of the stairs: they are at your back when you come down. */
    boom: createCameraBoom(Array.from({ length: steps }, (_, i) => volume({ x0: FOOT.x - 0.6, x1: FOOT.x + 0.6, z0: first + i * tread, z1 }, 0, (i + 1) * rise))),
    paints: [paint, ink],
    tick(seconds: number, _delta: number) {
      string.visible = Math.abs(stage.camera.position.z - 1.95) > 1.5; // or a bulb hangs in front of your nose
      for (const [i, on] of picture.entries()) on.visible = i === Math.floor(seconds * 1.6) % 2;
      if (!stage.calm) bulbs.color.set("#ffd9a0").multiplyScalar(0.97 + 0.03 * Math.sin(seconds * 3.1));
    },
  };
}

/** The stairwell in the lounge floor at STAIRS, with its railing. The floor needs a hole there. Only props of the lounge, as it is there from the start. */
export function createStairs(font: string) {
  const root = new T.Group();
  const paint = surfaced();
  root.position.set(STAIRS.x, 0, STAIRS.z - STAIRS.long); // its far end: the steps go up towards +z
  const [half, long, deep] = [STAIRS.wide / 2, STAIRS.long, 2.8];
  const WALNUT = "wood #53301f";
  const inside = group(root, [0, 0, 0]);

  // The shaft, then its steps. The floor is the last one
  const shaft = (paintOf: string, low: number, high: number, rows: number, off = 0) => {
    sheet(inside, paintOf, [4, rows], (u, v) => [(u * 2 - 1) * (half - off), low + (high - low) * v, off]);
    for (const s of [-1, 1]) sheet(inside, paintOf, [10, rows], (u, v) => [s * (half - off), low + (high - low) * v, s > 0 ? long * u : long * (1 - u)]);
  };
  shaft(LOWER, -deep, -deep + DADO, 5);
  shaft(LINE, -deep + DADO, -deep + DADO + COURSE, 1);
  shaft(UPPER, -deep + DADO + COURSE, -0.2, 6);
  shaft(WALNUT, -0.21, 0, 1, 0.012); // the boards that hide the beams of the floor
  const steps = 11;
  const [rise, tread] = [deep / (steps + 1), 0.2433];
  flight(inside, [0, -deep, long - steps * tread], steps, rise, tread, half * 2 - 0.02);
  block(inside, [half * 2, rise, 0.02], "wood #54392a", [0, -rise / 2, long + 0.004]);
  sheet(inside, "concrete #978c7c", [4, 2], (u, v) => [(u * 2 - 1) * half, -deep, 0.4 * (1 - v)]);
  const slope = Math.atan2(rise, tread);
  for (const s of [-1, 1]) {
    // A rail on the wall, and what holds it
    const rail = rod(inside, 0.022, 3.55, "wood #7d4b2c", [s * (half - 0.075), -0.52, long / 2 + 0.05]);
    rail.rotation.x = Math.PI / 2 - slope;
    for (const z of [0.5, 1.5, 2.5]) {
      const y = -0.52 + ((z - long / 2 - 0.05) * rise) / tread;
      rod(inside, 0.008, 0.08, "metal #a58449", [s * (half - 0.04), y - 0.03, z]).rotation.z = Math.PI / 2;
      rod(inside, 0.028, 0.008, "metal #a58449", [s * (half - 0.004), y - 0.03, z]).rotation.z = Math.PI / 2;
    }
  }
  const well = merge(inside, paint);
  tone(well, well.geometry.attributes.position.count, ({ x, y, z }, c) => {
    const corner = (1 - 0.35 * near(half - Math.abs(x), 0.12)) * (1 - 0.35 * near(z, 0.15));
    c.multiplyScalar(corner * T.MathUtils.lerp(0.42, 1, T.MathUtils.smoothstep(y, -1.1, 0.05)));
  });
  // The lamps of the basement shine up from below: light that is added to the walls and steps
  const shine = new T.MeshBasicMaterial({ color: "#ffffff", vertexColors: true, blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
  const lit = well.geometry.clone();
  const { position, normal, color } = lit.attributes;
  const [glow, own] = [new T.Color(), new T.Color()];
  for (let i = 0; i < position.count; i++) {
    const down = T.MathUtils.smoothstep(-position.getY(i), 0.25, deep);
    const facing = 0.55 + 0.45 * Math.max(0, -normal.getZ(i)) + 0.2 * Math.max(0, normal.getY(i));
    glow.set("#ff9d4a").multiplyScalar(1.5 * down ** 1.5 * facing).multiply(own.fromBufferAttribute(color, i));
    color.setXYZ(i, glow.r, glow.g, glow.b);
  }
  for (const name of ["surface", "finish"]) lit.deleteAttribute(name);
  add(root, lit, Object.assign(shine, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), [0, 0, 0]).castShadow = false;

  /* ---------- the railing: turned wood, on a frame round the hole ---------- */
  const rails = group(root, [0, 0, 0]);
  const out = half + 0.065;
  const post = new T.LatheGeometry([[0, 0], [0.017, 0], [0.017, 0.1], [0.012, 0.115], [0.019, 0.14], [0.021, 0.24], [0.012, 0.42], [0.016, 0.445], [0.011, 0.47], [0.012, 0.6], [0.017, 0.64], [0.017, 0.74]].map(([r, y]) => new T.Vector2(r, y)), 7);
  const side = (to: T.Object3D, wide: number) => {
    box(to, [wide, 0.05, 0.13], WALNUT, [0, 0.022, 0], 0.012);
    box(to, [wide, 0.035, 0.05], WALNUT, [0, 0.82, 0], 0.008);
    box(to, [wide, 0.045, 0.085], "wood #6b3e26", [0, 0.86, 0], 0.02);
    const count = Math.round(wide / 0.135);
    for (let i = 0; i < count; i++) add(to, post.clone(), WALNUT, [((i + 0.5) / count - 0.5) * (wide - 0.04), 0.06, 0]);
  };
  side(group(rails, [0, 0, -0.065]), out * 2 - 0.1);
  for (const s of [-1, 1]) side(group(rails, [s * out, 0, long / 2], Math.PI / 2), long + 0.03);
  for (const x of [-out, out]) for (const z of [-0.065, long + 0.075]) {
    box(rails, [0.115, 0.16, 0.115], WALNUT, [x, 0.08, z], 0.01);
    box(rails, [0.1, 0.86, 0.1], WALNUT, [x, 0.5, z], 0.012);
    box(rails, [0.135, 0.03, 0.135], "wood #6b3e26", [x, 0.945, z], 0.01);
    ball(rails, 0.052, "wood #6b3e26", [x, 1.0, z]);
    rod(rails, 0.03, 0.03, WALNUT, [x, 0.965, z]);
  }
  box(rails, [half * 2 + 0.02, 0.022, 0.09], "metal #a58449", [0, 0.004, long + 0.03], 0.006); // a brass edge where you step down
  const COLORS: [string, string, string] = ["#23463a", "#f0e6cc", "#d8ccb0"];
  sign(rails, t("Basement"), font, [0.62, 0.17], [0, 0.62, -0.02], COLORS);
  sign(group(rails, [0, 0, -0.13], Math.PI), t("Basement"), font, [0.62, 0.17], [0, 0.62, 0], COLORS);
  merge(rails, paint);

  const { x, z } = root.position;
  const wall = out + 0.07;
  const solids: Solid[] = [
    { x0: x - wall, x1: x + wall, z0: z - 0.13, z1: z }, { x0: x - wall, x1: x - half, z0: z - 0.13, z1: z + long + 0.13 }, { x0: x + half, x1: x + wall, z0: z - 0.13, z1: z + long + 0.13 },
  ];
  return { group: root, solids, paints: [paint] };
}
