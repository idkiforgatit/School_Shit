// What is around the school: streets, houses with their gardens, shops, a church, a river, fields and hills.
// The houses and cars are props (art/props/town.py and cars.py) that get their colours here; where they stand follows from the streets.
import * as T from "three";
import { planting } from "./foliage";
import { add, block, group, merge, rod, seeded, type Vec3 } from "./kit";
import { HALL } from "./plan";
import { prop, scatter } from "./props";
import type { Paints } from "./shell";
import { finishOf, read } from "./surface";
import { blob } from "./tunnel";
import type { Spot2 } from "./walk";
import { file } from "./file";

export const GRASS = "grass #697c46";
const [ROAD, PATCH, LINE] = ["asphalt #6f6c69", "asphalt #5b5959", "asphalt #cfc8b8"];
const [KERB, PAVING, HEDGE, WALL, FENCE] = ["stone #aaa294", "paving #a89f90", "grass #56663a", "rubble #a2977f", "planks #6d5a45"];
const SHADE = "grass #3b472a"; // a hedge under its leaves
const BRICKS = ["brick #8f6455", "brick #7f5a4d", "brick #9a7560", "brick #8b6f60", "brick #94694f"];
const PLASTERS = ["wall #d8ccb3", "wall #c8b594", "wall #cbcdc1", "wall #c4ab92", "wall #b4bdb2", "wall #cfc4b0"];
const BOARDS = ["planks #bdb9a8", "planks #93a09b", "planks #b8a88b", "planks #8b9486"];
const SHEDS = ["boards #8a7560", "boards #75695a", "boards #6b5a48", "boards #6d7468"];
const ROOFS = ["slate #5e6a70", "slate #55595d", "pantiles #7f5a4b", "pantiles #6f5146", "slate #6b625b"];
const GLOSS = ["#2f5a4f", "#7a2f2b", "#2c4a66", "#b08a3a", "#3d3a44", "#6a7f63", "#8a5433", "#b9b7ae", "#8f9ba0", "#a3b5ae"].map((c) => `gloss ${c}`);
/** Car paint: as smooth as glass, so that it shows the sky. */
const COATS = ["#c9ccca", "#8f9699", "#3f4549", "#1f2326", "#27425f", "#7d1f1f", "#2f473b", "#a9a08a", "#7f9cab", "#d9d8d2"].map((c) => `glass ${c}`);
const FIELDS = ["grass #7c8449", "planks #a39a5c", "planks #b39f63", "grass #667a43", "soil #7d6a4f", "planks #8f9156", "grass #72804a", "planks #6f7f4c"];

/** Streets over the hills, by the points they pass. `half` is the width from the middle to the kerb, `walk` that of the pavement. */
type Street = { way: [x: number, z: number][]; half: number; walk: number };
const MAIN: Street = { way: [[-320, -40], [-215, -14], [-140, 16], [-100, 22.4], [-75, 22.4], [9, 22.4], [90, 22.4], [112, 21], [160, 6], [230, -30], [320, -44]], half: 3.8, walk: 2.2 };
/** Behind the yard; cars pass here. */
const BACK: Street = { way: [[-320, -170], [-200, -100], [-130, -56], [-96, -37], [-70, -34], [9, -34], [80, -34], [106, -40], [150, -70], [210, -124], [320, -170]], half: 3, walk: 1.6 };
const STREETS: Street[] = [
  MAIN,
  BACK,
  { way: [[-46, 22.4], [-46, -4], [-46, -34], [-49, -62], [-62, -96], [-60, -140], [-92, -210]], half: 2.6, walk: 1.5 },
  { way: [[62, 47], [62, 22.4], [62, -6], [62, -34], [67, -64], [84, -98], [92, -150], [130, -220]], half: 2.6, walk: 1.5 },
  { way: [[-24, 22.4], [-24, 47], [-22, 70], [-21, 82]], half: 2.6, walk: 1.2 },
  { way: [[-20, 96], [-15, 112], [-24, 150], [8, 215]], half: 2.6, walk: 1.2 }, // over the bridge
  { way: [[24, -34], [24, -60], [15, -94], [26, -132], [8, -200]], half: 2.5, walk: 1.2 },
  { way: [[-62, -96], [-24, -104], [15, -94], [50, -99], [84, -98]], half: 2.5, walk: 1.2 },
  { way: [[-24, 47], [18, 49], [62, 47], [96, 52], [140, 46]], half: 2.6, walk: 1.5 },
];
/** The room each kind takes along the street and away from it, its front garden, the way to the next one, where its door is, and its garage. */
const HOUSES = {
  terrace: { wide: 4.8, deep: 11.7, garden: 2.4, gap: 0, door: 1.45, walls: BRICKS },
  cottage: { wide: 12.5, deep: 7.7, garden: 4.6, gap: 3, door: -2.1, walls: ["rubble #a99f8c", "rubble #b0a287", ...PLASTERS] },
  semi: { wide: 13.4, deep: 9, garden: 5.4, gap: 3.6, door: 4.7, walls: BRICKS },
  villa: { wide: 11.5, deep: 11.6, garden: 6.5, gap: 5, door: 0, walls: [...PLASTERS, ...BRICKS] },
  timber: { wide: 7.3, deep: 10.2, garden: 2.6, gap: 3.4, door: -1.4, walls: BRICKS },
  boarded: { wide: 8.9, deep: 9.5, garden: 5, gap: 4, door: -0.8, walls: BOARDS },
  detached: { wide: 12.4, deep: 9.5, garden: 5.4, gap: 2.6, door: -0.7, garage: 4.3, walls: BRICKS },
  modern: { wide: 10.8, deep: 9.2, garden: 5.4, gap: 3.4, door: 0.35, garage: 3.35, walls: ["wall #d9d5ca", "wall #cbcdc8", "wall #d8ccb3"] },
  flats: { wide: 15.5, deep: 11, garden: 3.6, gap: 4, door: 0, walls: BRICKS },
} satisfies Record<string, { wide: number; deep: number; garden: number; gap: number; door: number; garage?: number; walls: string[] }>;
type House = keyof typeof HOUSES;
/** What comes near the school, one after the other, so that some of everything is seen. */
const AROUND: House[] = ["detached", "semi", "modern", "cottage", "villa", "flats", "timber", "boarded"];
const DEEP = 0.6; // as in town.py: so far their walls go on below the floor, for slopes
/** What cars.py made: where the wheels go, from the middle of the car, how far out and how large. */
const CARS = {
  hatch: { axles: [-1.27, 1.29], out: 0.885, r: 0.31, wheel: "wheel-cover" },
  saloon: { axles: [-1.4, 1.42], out: 0.91, r: 0.325, wheel: "wheel" },
  estate: { axles: [-1.38, 1.44], out: 0.9, r: 0.32, wheel: "wheel" },
  suv: { axles: [-1.3, 1.36], out: 0.94, r: 0.365, wheel: "wheel" },
  city: { axles: [-1.13, 1.17], out: 0.81, r: 0.3, wheel: "wheel-cover" },
  van: { axles: [-1.62, 1.72], out: 0.96, r: 0.33, wheel: "wheel-cover" },
  bus: { axles: [-2.5, 3], out: 1.09, r: 0.48, wheel: "wheel-cover" },
};
type Car = keyof typeof CARS;
/** Where its four wheels stand: along it, across it, and which way they face. */
const wheelsOf = ({ axles, out }: (typeof CARS)[Car]) => axles.flatMap((x) => [1, -1].map((s) => ({ x, z: s * (out - 0.115), turn: s > 0 ? 0 : Math.PI })));
const RIM = 0.32; // the radius of the wheels as they were made
/** Where no house comes by itself, as x0, x1, z0, z1: the school, the churchyard with the pitch beside it, the shops with the green, and the allotments. */
const KEEP = [[-19, 33, -31, 19], [-32, 20, -84, -38], [-20, 57, 25, 44], [26, 58, 53, 76]];
const NEAR = 74; // metres from the school, for houses with all their detail

/** What the grounds lend: meshes that get merged later, without and with shadows, and ways to put something in them. */
type Tools = {
  flat: T.Object3D;
  front: T.Object3D;
  lampPost: (to: T.Object3D, x: number, z: number, side: number) => void;
  /** Merges something tall, which then disappears while it is between the camera and you. */
  hide: (thing: T.Object3D) => void;
  random: () => number; // left alone here: the town must not change whenever the yard does
};

/* ---------- the lie of the land ---------- */

const EDGE = 330; // metres to the end of the world
const riverAt = (x: number) => 88 + 9 * Math.sin(x * 0.017 + 0.7);

/** How high the ground is. The school and the streets round it are on the flat. */
function ground(x: number, z: number) {
  const out = Math.hypot(Math.max(0, Math.abs(x - 6) - 66), Math.max(0, Math.abs(z - 16) - 64));
  if (!out) return 0;
  const a = Math.atan2(z, x);
  const high = 44 * T.MathUtils.smoothstep(out, 0, 290) * (0.72 + 0.28 * Math.sin(a * 3 + 1.2) + 0.12 * Math.sin(a * 7));
  const rolling = 2.6 * Math.sin(x * 0.028 + 1) * Math.sin(z * 0.033) * Math.min(1, out / 60);
  return (high + rolling) * (1 - 0.92 * Math.exp(-(((z - riverAt(x)) / 46) ** 2)));
}

/** The slope of the ground in a direction, as an angle. */
const lean = (x: number, z: number, dx: number, dz: number) => Math.atan2(ground(x + dx, z + dz) - ground(x - dx, z - dz), 2);

/** Runs a cross-section, from left to right in [across, up], along a way over the hills. `wild` is how unevenly it has grown. */
function strip(to: T.Object3D, way: Spot2[], section: [number, number][], paint: string, wild = 0) {
  const rows = way.map(({ x, z }, i) => {
    const [a, b] = [way[Math.max(0, i - 1)], way[Math.min(way.length - 1, i + 1)]];
    const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return section.map(([out, up]): Vec3 => {
      const [px, pz] = [x - ((b.z - a.z) / long) * out, z + ((b.x - a.x) / long) * out];
      return [px, ground(px, pz) + up * (1 + wild * Math.sin(px * 1.9 + pz * 1.3 + out * 5)), pz];
    });
  });
  const spots: number[] = [];
  for (let i = 1; i < rows.length; i++)
    for (let k = 1; k < section.length; k++) {
      const [p, q, r, s] = [rows[i - 1][k - 1], rows[i - 1][k], rows[i][k - 1], rows[i][k]];
      spots.push(...p, ...q, ...r, ...q, ...s, ...r);
    }
  // What stands up is closed at both ends
  if (section.length > 3)
    for (let k = 2; k < section.length; k++) {
      const [a, z] = [rows[0], rows[rows.length - 1]];
      spots.push(...a[0], ...a[k], ...a[k - 1], ...z[0], ...z[k - 1], ...z[k]);
    }
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(spots, 3));
  add(to, shape, paint, [0, 0, 0]);
}
/** A line in pieces short enough to follow the hills. */
function between(a: Spot2, b: Spot2, step = 5) {
  const count = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / step));
  return Array.from({ length: count + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / count, z: a.z + ((b.z - a.z) * i) / count }));
}
const curve = ({ way }: Street) => new T.CatmullRomCurve3(way.map(([x, z]) => new T.Vector3(x, 0, z)));

/* ---------- paint ---------- */

/** Paints what the models leave white, by what it is made of there: { brick: "wall #d8ccb3" } gives the house plaster instead. */
function painted(mesh: T.Mesh, swap: Record<string, string>) {
  const shape = (mesh.geometry = mesh.geometry.clone());
  const { surface, color, finish } = shape.attributes;
  if (!surface) return mesh;
  const swaps = new Map(Object.entries(swap).map(([from, to]) => {
    const [kind, tint] = read(to);
    return [finishOf(from).layer, { ...finishOf(kind), scale: finishOf(from).size / finishOf(kind).size, tint: new T.Color(tint) }];
  }));
  for (let i = 0; i < surface.count; i++) {
    const to = swaps.get(surface.getZ(i));
    const open = color.getX(i);
    if (!to || color.getY(i) !== open || color.getZ(i) !== open) continue;
    surface.setXYZ(i, surface.getX(i) * to.scale, surface.getY(i) * to.scale, to.layer);
    color.setXYZ(i, to.tint.r * open, to.tint.g * open, to.tint.b * open);
    (finish.array as Uint8Array).set(to.finish, i * 4);
  }
  return mesh;
}

/** Where the pictures of art/panes.py are in textures/panes.webp: x, y, width and height. */
const SHEET = [1024, 1112];
type Cell = readonly [x: number, y: number, w: number, h: number];
const TALL = [0, 1, 2, 3, 4, 5, 6, 7].map((i): Cell => [i * 128 + 2, 2, 124, 186]);
const BROAD = [0, 1, 2, 3].map((i): Cell => [i * 256 + 2, 194, 252, 186]);
const PICTURES = {
  bakery: [2, 386, 508, 244], books: [514, 386, 508, 244], grocer: [2, 642, 508, 244], post: [514, 642, 508, 244],
  ginger: [0, 896, 448, 216], owl: [449, 897, 126, 166], hours: [576, 896, 128, 104], fair: [705, 897, 62, 110], church: [769, 897, 110, 110],
} satisfies Record<string, Cell>;

/** What one sees behind the panes, and painted signs. All of it is one mesh, and the rooms where somebody is at home glow at night. */
class Windows {
  private spots: number[] = [];
  private uv: number[] = [];
  private colors: number[] = [];
  constructor(private random: () => number) {}
  /** Finds the panes of a house. `share` of them have the light on; `shop` is what is behind those on the ground floor. */
  take(mesh: T.Mesh, share: number, shop?: Cell) {
    mesh.updateWorldMatrix(true, false);
    const { index, attributes: { position, finish, surface } } = mesh.geometry;
    const [glass, back] = [finishOf("glass").finish[0], finishOf("wallpaper").layer];
    const panes: { corners: Set<number>; triangles: number[] }[] = [];
    for (let i = 0; index && i < index.count; i += 3) {
      const corners = [0, 1, 2].map((k) => index.getX(i + k));
      if ((finish.array as Uint8Array)[corners[0] * 4] !== glass && surface.getZ(corners[0]) !== back) continue;
      if (!panes.length || !corners.some((c) => panes.at(-1)!.corners.has(c))) panes.push({ corners: new Set(), triangles: [] });
      for (const c of corners) panes.at(-1)!.corners.add(c), panes.at(-1)!.triangles.push(c);
    }
    const [p, q] = [new T.Vector3(), new T.Vector3()];
    for (const { corners, triangles } of panes) {
      const at = new Map([...corners].map((c) => [c, new T.Vector3().fromBufferAttribute(position, c).applyMatrix4(mesh.matrixWorld)]));
      const [a, b, c] = triangles.map((i) => at.get(i)!);
      const out = p.subVectors(b, a).cross(q.subVectors(c, a)).normalize();
      if (Math.abs(out.y) > 0.5) continue; // a glass roof
      const along = ({ x, z }: T.Vector3) => x * out.z - z * out.x;
      const [left, right] = [Math.min, Math.max].map((f) => f(...[...at.values()].map(along)));
      const [low, high] = [Math.min, Math.max].map((f) => f(...[...at.values()].map((v) => v.y)));
      const wide = (right - left) / (high - low);
      const from = wide > 0.95 ? BROAD : TALL;
      const [x, y, w, h] = corners.size > 4 ? PICTURES.church : shop && low < 2.1 ? shop : from[Math.floor(this.random() * from.length)];
      // It fills the pane; what is too much goes from both sides, or from below in the small ones over doors
      const fit = (wide * h) / w;
      const [across, down] = [Math.min(1, Math.max(0.75, fit)), Math.min(1, 1.35 / fit)];
      const turned = from === TALL && !shop && this.random() < 0.5 ? -1 : 1;
      const light = shop ? 1 : this.random() < share ? 0.4 + this.random() * 0.5 : 0;
      const tint = new T.Color(["#ffffff", "#ffe2b8", "#ffc890", "#f0e6d0"][Math.floor(this.random() * 4)]).multiplyScalar(light);
      for (const i of triangles) {
        const spot = at.get(i)!;
        const [u, v] = [((along(spot) - left) / (right - left) - 0.5) * across * turned + 0.5, ((high - spot.y) / (high - low)) * down];
        this.spots.push(...spot), this.uv.push((x + u * w) / SHEET[0], 1 - (y + v * h) / SHEET[1]), this.colors.push(...tint);
      }
    }
  }
  /** Something painted on a wall or a board, by the middle of it. */
  sign([x, y, w, h]: Cell, at: Vec3, turn: number, high: number) {
    const board = new T.PlaneGeometry((high * w) / h, high).toNonIndexed().rotateY(turn).translate(...at);
    const { position, uv } = board.attributes;
    this.spots.push(...position.array), this.colors.push(...Array<number>(18).fill(0));
    for (let i = 0; i < uv.count; i++) this.uv.push((x + uv.getX(i) * w) / SHEET[0], 1 - (y + (1 - uv.getY(i)) * h) / SHEET[1]);
  }
  done(to: T.Object3D, paint: T.Material) {
    const shape = new T.BufferGeometry();
    for (const [name, values, size] of [["position", this.spots, 3], ["uv", this.uv, 2], ["color", this.colors, 3]] as const) shape.setAttribute(name, new T.Float32BufferAttribute(values, size));
    shape.computeVertexNormals();
    add(to, shape, paint, [0, 0, 0]).castShadow = false;
  }
}

/** Glass with a picture behind it. The colour of a corner is how much light comes out there at night. */
function windowPaint(like: T.MeshStandardMaterial) {
  const map = new T.TextureLoader().load(file("/textures/panes.webp"));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const paint = new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: "#ffcf7f", color: "#c9cdd0", roughness: 0.12, vertexColors: true, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  paint.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", "").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;");
  };
  for (const key of ["envMap", "envMapIntensity"] as const) Object.defineProperty(paint, key, { get: () => like[key], set() {} });
  return paint;
}

/** Puts what was planted on the flat onto the hills, and makes the green of it older and different from place to place. */
function settle(mesh: T.Mesh) {
  const { position, color } = mesh.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    const tone = 0.5 + 0.5 * Math.sin(x * 0.09 + 2) * Math.sin(z * 0.11);
    position.setY(i, position.getY(i) + ground(x, z));
    color.setXYZ(i, color.getX(i) * (0.8 + tone * 0.16), color.getY(i) * (0.82 + tone * 0.08), color.getZ(i) * (0.95 - tone * 0.1));
  }
}

/* ---------- the town ---------- */

export function buildTown(room: T.Object3D, paints: Paints, { flat, front, lampPost, hide }: Tools) {
  const random = seeded(46); // with this one every kind comes within sight of the yard
  const pick = <X,>(from: readonly X[]) => from[Math.floor(random() * from.length)];
  // What is near in two halves, north and south, and what is far in six slices, so that those behind the camera aren't drawn
  const parts = Array.from({ length: 8 }, () => group(room, [0, 0, 0]));
  const woods = parts.map((p) => planting(p, false));
  const land = group(room, [0, 0, 0]);
  const far = ({ x, z }: Spot2) => Math.hypot(x - 7, z + 6);
  const side = (x: number, z: number) => (far({ x, z }) < 95 ? (z < -4 ? 0 : 1) : 2 + (Math.round((Math.atan2(z + 6, x - 7) / Math.PI) * 3) + 6) % 6);
  const spot = (x: number, z: number, turn = 0) => group(parts[side(x, z)], [x, ground(x, z), z], turn);
  const homes = new Windows(seeded(11));
  const behind = windowPaint(paints.outside);
  const tree = (x: number, z: number, size: number, kind: "far" | "pine" = random() < 0.15 ? "pine" : "far") => woods[side(x, z)][kind](group(parts[side(x, z)], [0, ground(x, z), 0]), x, z, size);

  const clump = (x: number, z: number, size: number) => woods[side(x, z)].clump(x, z, size); // settle() lifts them onto the hills

  /* What is taken already, by the square metre */
  const taken = new Uint8Array((EDGE * 2) ** 2);
  /** Is all of a turned rectangle free? `take` marks it as well. */
  function plot(x: number, z: number, turn: number, wide: number, deep: number, take = false) {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const at = (metres: number) => T.MathUtils.clamp(Math.round(metres) + EDGE, 0, EDGE * 2 - 1);
    let free = true;
    for (let a = -wide / 2; a <= wide / 2 + 0.4; a += 0.8)
      for (let b = -deep / 2; b <= deep / 2 + 0.4; b += 0.8) {
        const i = at(z - a * s + b * c) * EDGE * 2 + at(x + a * c + b * s);
        free &&= !taken[i];
        if (take) taken[i] = 1;
      }
    return free;
  }
  for (const [x0, x1, z0, z1] of KEEP) plot((x0 + x1) / 2, (z0 + z1) / 2, 0, x1 - x0, z1 - z0, true);

  /* ---------- streets ---------- */

  const lines = STREETS.map((street) => {
    const line = curve(street);
    const points: Spot2[] = line.getSpacedPoints(Math.round(line.getLength() / 3));
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      plot(a.x, a.z, -Math.atan2(b.z - a.z, b.x - a.x), 4, (street.half + street.walk) * 2 - 0.8, true);
    }
    return { ...street, points };
  });
  /** The line beside a way. */
  const beside = (points: Spot2[], out: number) =>
    points.map(({ x, z }, i) => {
      const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
      const long = Math.hypot(b.x - a.x, b.z - a.z);
      return { x: x - ((b.z - a.z) / long) * out, z: z + ((b.x - a.x) / long) * out };
    });
  /** The stretches of a line that don't have to stop for something. */
  const runs = (way: Spot2[], stop: (at: Spot2) => boolean) =>
    way.reduce<Spot2[][]>((all, at) => (stop(at) ? all.push([]) : all.at(-1)!.push(at), all), [[]]).filter((run) => run.length > 1);

  for (const [n, line] of lines.entries()) {
    const { half, walk } = line;
    const points = line.points.filter((at, i, { length }) => far(at) < 130 || i % 3 === 0 || i === length - 1);
    const up = 0.02 + n * 0.002;
    const crossed = ({ x, z }: Spot2) => lines.some((l) => l !== line && l.points.some((p) => Math.hypot(p.x - x, p.z - z) < l.half + 0.4));
    strip(land, points, [[-half, up], [0, up + 0.03], [half, up]], ROAD);
    for (const s of [-1, 1]) {
      const edge = beside(points, s * half);
      strip(land, points, [[s < 0 ? -half - walk : half, 0.006], [s < 0 ? -half : half + walk, 0.006]], PAVING); // shows where pavements stop for another road
      const order = (section: [number, number][]) => (s < 0 ? section.map(([out, high]): [number, number] => [-out, high]).reverse() : section);
      const flush = (at: Spot2) => crossed(at) || far(at) > 130; // no step
      for (const run of runs(edge, flush)) strip(land, run, order([[0, 0], [0, 0.12], [0.3, 0.13]]), KERB);
      // The grounds have their own pavement along the school
      for (const run of runs(edge, (at) => flush(at) || (!n && s < 0 && at.x > -60 && at.x < 74))) strip(land, run, order([[0.3, 0.125], [walk, 0.13], [walk + 0.03, -0.06]]), PAVING);
    }
    if (half >= 3)
      for (const run of runs(points, (at) => far(at) > 150 || (!n && Math.abs(at.x - HALL.x) < 5)))
        for (let i = 1; i < run.length; i += 2) strip(land, [run[i - 1], { x: (run[i - 1].x + run[i].x) / 2, z: (run[i - 1].z + run[i].z) / 2 }], [[-0.06, up + 0.045], [0.06, up + 0.045]], LINE);
    for (const [i, { x, z }] of points.entries()) {
      if (!i || far({ x, z }) > 80 || random() > 0.22) continue;
      const across = (random() - 0.5) * half * 1.3;
      const turn = -Math.atan2(z - points[i - 1].z, x - points[i - 1].x);
      const at = group(land, [x, ground(x, z) + up + 0.03 * (1 - Math.abs(across) / half), z], turn);
      if (random() < 0.7) block(at, [1 + random() * 2.4, 0.012, 0.7 + random()], PATCH, [0, 0, across]);
      else block(at, [0.6, 0.014, 0.6], "dull #55524e", [0, 0, across]);
    }
  }
  const road = MAIN.way[5][1]; // where the main street passes the gate
  for (let i = 0; i < 7; i++) block(flat, [0.44, 0.02, 7], LINE, [HALL.x - 2.4 + i * 0.8, 0.058, road]);
  for (let x = -52; x < 72; x += 9.5) block(land, [0.5, 0.02, 0.34], "dull #3f3d3b", [x, 0.02, road - MAIN.half + 0.26]);

  /* ---------- houses ---------- */

  type Look = { wall: string; roof: string; door: string };
  type Way2 = [x: number, z: number];
  /** Along both sides of every street, wherever there is room for one and its garden. */
  function house(kind: House, x: number, z: number, turn: number, { wall, roof, door }: Look, back: number) {
    const { wide, deep, garden, gap, door: doorAt, garage }: { garage?: number } & (typeof HOUSES)[House] = HOUSES[kind];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const at = (a: number, b: number) => ({ x: x + a * c + b * s, z: z - a * s + b * c }); // to its right, and towards the street
    const near = far({ x, z }) < NEAR;
    const corners = [at(-wide / 2, -deep / 2), at(wide / 2, -deep / 2), at(-wide / 2, deep / 2), at(wide / 2, deep / 2)].map((p) => ground(p.x, p.z));
    const [low, high] = [Math.min(...corners), Math.max(...corners)];
    const part = parts[side(x, z)];
    const home = painted(prop(part, `town/${near ? "" : "far-"}${kind}`, [x, low + (high - low) * 0.7 - DEEP, z], turn), { brick: wall, wall: kind === "timber" ? "wall #ded3bd" : wall, slate: roof, gloss: door });
    homes.take(home, 0.5);
    if (high - low > 0.6) block(group(part, [x, low, z], turn), [wide - 0.6, 3, deep - 0.6], WALL, [0, (high - low) * 0.7 - 1.5, 0]);
    if (far({ x, z }) > 130) return;

    // The garden: something along the street with a gap for the path, fences between the neighbours
    const [half, edge, end] = [(wide + gap) / 2, deep / 2 + garden, -deep / 2 - back];
    const line = (from: Spot2, to: Spot2, what: "hedge" | "wall" | "fence") => {
      const way = between(from, to, what === "hedge" && near ? 1.2 : 5);
      if (what === "hedge" && near) for (let i = 1; i < way.length; i++) woods[side(x, z)].cover([way[i - 1].x, 0, way[i - 1].z], [way[i].x, 0, way[i].z], 0.85, 1.1, 18);
      if (what === "hedge") strip(part, way, near ? [[-0.32, -0.1], [-0.4, 0.75], [-0.24, 1.1], [0.24, 1.1], [0.4, 0.7], [0.32, -0.1]] : [[-0.4, -0.1], [-0.3, 1.2], [0.3, 1.2], [0.4, -0.1]], near ? SHADE : HEDGE, 0.05);
      else if (what === "wall") strip(part, way, [[-0.14, -0.1], [-0.14, 0.75], [0.14, 0.75], [0.14, -0.1]], WALL);
      else strip(part, way, [[-0.03, -0.1], [-0.03, 1.5], [0.03, 1.5], [0.03, -0.1]], FENCE);
    };
    const border = kind === "terrace" ? "wall" : pick(["hedge", "hedge", "wall"] as const);
    const drive = garage ?? (gap && wide > 8.5 && kind !== "flats" && random() < 0.6 ? -half + 1.9 : undefined);
    let from = -half;
    for (const [a, w] of [[doorAt, 0.7], ...(drive === undefined ? [] : [[drive, 1.4]]), [half, 0]].sort((p, q) => p[0] - q[0])) {
      if (a - w - from > 0.4) line(at(from, edge), at(a - w, edge), border);
      from = Math.max(from, a + w);
    }
    if (kind === "terrace") line(at(half, edge - 0.2), at(half, deep / 2 + 0.2), "wall");
    line(at(half, kind === "terrace" ? -deep / 2 + 3 : edge - 0.2), at(half, end), kind === "terrace" ? "fence" : pick(["hedge", "fence"] as const));
    line(at(half, end), at(-half, end), "fence");
    const path = at(doorAt, edge - garden / 2);
    if (near) block(group(part, [path.x, ground(path.x, path.z), path.z], turn), [1, 0.08, garden + 0.3], PAVING, [0, -0.01, 0]);
    if (drive !== undefined) {
      const long = garage === undefined ? 6 : garden + 1.6;
      const [middle, p] = [at(drive, edge - long / 2 + 0.15), at(drive, edge - 2.7)];
      if (near) block(group(part, [middle.x, ground(middle.x, middle.z), middle.z], turn), [2.7, 0.06, long + 0.3], border === "wall" ? "gravel #a59b8b" : PAVING, [0, -0.01, 0]);
      if (random() < 0.7) car(p.x, p.z, turn + (random() < 0.7 ? Math.PI / 2 : -Math.PI / 2));
    }
    // What people have in the back
    const put = (a: number, b: number) => {
      const p = at(a, b);
      return group(part, [p.x, ground(p.x, p.z), p.z], turn);
    };
    const yard = (end - deep / 2) / 2;
    const roll = random();
    const corner = half - 1.6;
    if (roll < 0.55) painted(prop(put(-corner, end + 1.4), roll < 0.42 ? "town/shed" : "town/greenhouse", [0, -0.3, 0]), { boards: pick(SHEDS), slate: roof });
    if (near && random() < 0.4) washing(put(corner - 1, yard));
    if (near && random() < 0.4) block(put(corner * 0.3, end + 2), [2.6, 0.12, 1.8], "soil #5e5143", [0, 0, 0]);
    if (random() < 0.45) {
      const p = at((random() - 0.3) * half, end + 2 + random() * 2);
      tree(p.x, p.z, 0.8 + random() * 0.7);
    }
    // Bushes under the windows
    if (near && garden > 3)
      for (const a of [-0.36, -0.2, 0.2, 0.36].map((k) => k * wide)) {
        if (random() < 0.4 || Math.abs(a - doorAt) < 1.5 || (drive !== undefined && Math.abs(a - drive) < 2.2)) continue;
        const p = at(a, deep / 2 + 0.55);
        woods[side(x, z)].bush(p.x, p.z, 0.9, 0.8, 0.5 + random() * 0.3);
      }
  }
  function washing(to: T.Object3D) {
    for (const s of [-1, 1]) rod(to, 0.035, 2.1, "dull #8f938f", [0, 1.05, s * 2.2], 0.03, 5);
    block(to, [0.015, 0.015, 4.4], "fabric #d8d2c2", [0, 2, 0]);
    for (let z = -1.8; z < 1.7; z += 0.55 + random() * 0.4) {
      const high = 0.5 + random() * 0.6;
      block(to, [0.02, high, 0.45 + random() * 0.25], pick(["fabric #e2dccb", "fabric #8fa3ad", "fabric #a9574a", "fabric #c9a75a", "fabric #6f7f8c"]), [0, 1.98 - high / 2, z]).rotation.x = (random() - 0.5) * 0.06;
    }
  }
  function car(x: number, z: number, turn: number, kind: Car = pick(["hatch", "hatch", "saloon", "estate", "suv", "city"]), coat = pick(COATS)) {
    const near = kind === "van" || kind === "bus" || far({ x, z }) < 48;
    const at = group(spot(x, z), [0, 0.03, 0], turn);
    painted(prop(at, `town/${near ? "" : "far-"}${kind}`, [0, 0, 0]), { gloss: coat });
    if (near) for (const { x, z, turn } of wheelsOf(CARS[kind])) prop(at, `town/${CARS[kind].wheel}`, [x, 0, z], turn, CARS[kind].r / RIM);
  }

  let turns = 0;
  for (const { points, half, walk } of lines)
    for (const s of [-1, 1]) {
      let left = 0; // of a row of the same houses
      let kind: House = "semi";
      let look: Look = { wall: "", roof: "", door: "" };
      for (let i = 1, until = 0; i < points.length; i++) {
        if (i * 3 < until) continue;
        const [a, b] = [points[i - 1], points[i]];
        const away = far(a);
        if (away > 215 || (away > 125 && random() < 0.75)) continue;
        if (left < 1) {
          kind = away > 125 ? pick(["cottage", "boarded", "villa"]) : away < NEAR + 8 ? AROUND[turns++ % AROUND.length] : pick(["terrace", "terrace", "cottage", "semi", "semi", "villa", "timber", "boarded", "detached", "detached", "modern", "flats"]);
          left = kind === "terrace" ? 4 + Math.floor(random() * 4) : 1;
          look = { wall: pick(HOUSES[kind].walls), roof: pick(ROOFS), door: "" };
        }
        const { wide, deep, garden, gap } = HOUSES[kind];
        const long = Math.hypot(b.x - a.x, b.z - a.z);
        const [nx, nz] = [(-s * (b.z - a.z)) / long, (s * (b.x - a.x)) / long];
        const along = until - (i - 1) * 3 > 0 && until - (i - 1) * 3 <= 3 ? until - (i - 1) * 3 : 0; // where the last one ended
        const out = half + walk + 0.4 + garden + deep / 2;
        const middle = along + (wide + gap) / 2;
        const [x, z] = [a.x + ((b.x - a.x) / long) * middle + nx * out, a.z + ((b.z - a.z) / long) * middle + nz * out];
        const turn = Math.atan2(-nx, -nz);
        const back = [9, 6, 2.5].find((yard) => plot(x - (nx * (garden - yard)) / 2, z - (nz * (garden - yard)) / 2, turn, wide + gap - 1.4, deep + garden + yard - 1.4));
        if (!back) {
          left = 0;
          continue;
        }
        plot(x - (nx * (garden - back)) / 2, z - (nz * (garden - back)) / 2, turn, wide + gap - 1.4, deep + garden + back - 1.4, true);
        left--;
        until = (i - 1) * 3 + along + wide + gap + (left < 1 && kind === "terrace" ? 2.6 : 0);
        house(kind, x, z, turn, { ...look, wall: kind === "terrace" && random() < 0.25 ? pick(PLASTERS) : look.wall, door: pick(GLOSS) }, back);
      }
    }

  /* ---------- across the street from the school ---------- */

  const kerb = road + MAIN.half + MAIN.walk; // where the shops begin
  // Two rows with a green between them. They go when they are between the camera and you
  for (const row of [
    [["inn", -13.6, 3.8], ["grocer", -4.6, 3.8, 6.4], ["bakery", 1.7, 3.8, 6]],
    [["post", 17.6, 4.2, 5.6], ["books", 24.1, 4.2, 6.8], ...[0, 1, 2, 3, 4].map((i) => ["terrace", 30.4 + i * 4.8, 8.2] as const)],
  ] as const) {
    const shops = group(room, [0, 0, 0]);
    const upstairs = new Windows(seeded(row.length));
    for (const [name, x, back, wide] of row) {
      const model = painted(prop(shops, `town/${name}`, [x, -DEEP, kerb + back], Math.PI), { brick: name === "terrace" ? BRICKS[1] : pick(BRICKS), wall: "wall #d8ccb3", slate: name === "terrace" ? ROOFS[0] : pick(ROOFS), gloss: pick(GLOSS) });
      upstairs.take(model, 0.6, name in PICTURES ? PICTURES[name as "books"] : undefined);
      if (wide) upstairs.sign(PICTURES.hours, [x - wide / 2 + 0.8, 1.35, kerb + back - 4.2 + 0.86], Math.PI, 0.42); // on the glass of the door
    }
    if (row[0][0] === "inn") {
      for (const s of [-1, 1]) upstairs.sign(PICTURES.owl, [-8.4 + s * 0.045, 4, kerb + 3.8 - 4.75], (s * Math.PI) / 2, 1);
      upstairs.sign(PICTURES.ginger, [4.72, 4.4, kerb + 3.6], Math.PI / 2, 2.1);
    } else upstairs.sign(PICTURES.fair, [14.78, 1.7, kerb + 1.6], -Math.PI / 2, 0.8);
    upstairs.done(shops, behind);
    hide(shops);
  }
  for (let i = 0; i < 6; i++) strip(land, between({ x: 28 + i * 4.8, z: kerb + 0.1 }, { x: 28 + i * 4.8, z: kerb + 2.2 }), [[-0.1, 0], [-0.1, 0.8], [0.1, 0.8], [0.1, 0]], WALL);
  strip(land, between({ x: 9, z: kerb }, { x: 10.5, z: 44 }), [[-0.9, 0], [0, 0.03], [0.9, 0]], "gravel #a8977a");
  tree(12.4, 37, 2.1, "far");
  tree(6.4, 41, 1.6, "far");
  const cross = spot(6.6, 34);
  for (const [i, wide] of [2, 1.4, 0.8].entries()) block(cross, [wide, 0.24, wide], "stone #b9ae98", [0, 0.1 + i * 0.24, 0]);
  block(cross, [0.26, 2.2, 0.22], "stone #b9ae98", [0, 1.7, 0]);
  block(cross, [1, 0.24, 0.2], "stone #b9ae98", [0, 2.2, 0]);
  woods[1].flowers(6.6, 0, 34, 50, 3.4, 3.4);
  woods[1].bush(5.6, 30.2, 1.6, 0.9, 0.9);
  const street = group(parts[1], [0, 0, 0]);
  for (const [name, x, z, turn] of [["bench", 11.6, 33, -Math.PI / 2], ["bench", 4, kerb - 0.3, Math.PI], ["bin", 13.2, kerb - 0.4, 0], ["bench", -18, kerb - 0.3, Math.PI], ["bin", -7.8, kerb - 0.4, 1], ["utility-box", 28.6, kerb - 0.2, Math.PI], ["postbox", 14.4, kerb - 0.5, Math.PI], ["telephone", 13.6, 30, Math.PI], ["shelter", 41, kerb - 0.7, Math.PI], ["covered-car", -39, road + 2.7, Math.PI / 2]] as const)
    prop(street, `town/${name}`, [x, 0.03, z], turn);
  for (const x of [-15, -9.8, 19.8, 32, 47, -32, -60, 70]) car(x, road + 2.75, random() < 0.3 ? 0 : Math.PI);
  car(-3.2, road + 2.7, Math.PI, "van", "glass #d9d2c0");
  for (const x of [-22, -8, 25, 39]) lampPost(front, x, kerb - 2, -1);
  for (const x of [-1.5, 19.5]) lampPost(front, x, 18.05, 1);
  for (const x of [-34, -18, -2, 14, 30, 46]) lampPost(parts[0], x, -30.4, -1);
  const bus = group(room, [25, 0.03, 20.4], Math.PI);
  prop(bus, "town/bus", [0, 0, 0]);
  for (const { x, z, turn } of wheelsOf(CARS.bus)) prop(bus, "town/wheel-cover", [x, 0, z], turn, CARS.bus.r / RIM);
  hide(bus);

  /* ---------- the gardens on both sides of the school ---------- */

  const hedge = (a: Way2, b: Way2) => {
    const way = between({ x: a[0], z: a[1] }, { x: b[0], z: b[1] }, 1.6);
    strip(parts[side(...a)], way, [[-0.3, -0.1], [-0.38, 0.8], [-0.2, 1.2], [0.2, 1.25], [0.38, 0.75], [0.3, -0.1]], SHADE, 0.15);
    for (let i = 1; i < way.length; i++) woods[side(...a)].cover([way[i - 1].x, 0, way[i - 1].z], [way[i].x, 0, way[i].z], 0.9, 1.3, 38);
  };
  const place = (name: string, x: number, z: number, turn = 0, scale = 1, y = 0) => prop(spot(x, z), `town/${name}`, [0, y, 0], turn, scale);
  const bed = (x: number, z: number, wide: number, deep: number) => block(parts[side(x, z)], [wide, 0.16, deep], "soil #5e5143", [x, 0, z]);
  for (const [a, b] of [[[-20, 15.8], [-13.6, 15.8]], [[-20.4, -29], [-13.6, -29]], [[-20, -6.4], [-13.6, -6.4]], [[27.6, 15.8], [34.6, 15.8]], [[27.6, -29], [34.6, -29]], [[27.6, -5.6], [34, -5.6]]] as [Way2, Way2][]) hedge(a, b);
  // West: children and washing behind, vegetables in front
  place("trampoline", -16.6, -24.6);
  place("pool", -15.4, -20.2);
  for (const [x, z, turn] of [[-18.9, -18.2, 1.2], [-17.6, -17, 2.8]]) place("garden-chair", x, z, turn);
  block(parts[0], [3.2, 0.06, 3], PAVING, [-18.8, 0, -17.6]);
  washing(spot(-17.2, -11.4, 1.35));
  for (const [x, z, size] of [[-14.9, -15, 0.95], [-19.2, -8.6, 0.8], [-15, -8.6, 0.85]]) tree(x, z, size, "far");
  for (const [i, z] of [-3.6, -0.2, 3.2].entries()) {
    bed(-16.6, z, 4.2, 2.3);
    for (let k = 0; k < 24; k++) {
      const [px, pz] = [-18.4 + (k % 8) * 0.52, z - 0.7 + Math.floor(k / 8) * 0.7];
      if (i === 1) k % 2 || woods[1].stand("beans", px, 0.08, pz, 0.7, "#ffffff", 1.8);
      else if (k % 3 !== 1 || i) woods[1].rosette(px, 0.1, pz, 0.34 + random() * 0.14, pick(["#eaf2e2", "#d9e6a8"]));
    }
  }
  place("greenhouse", -18.2, 7.4, Math.PI / 2, 1, -0.3);
  place("shed", -14.9, 7.6, -Math.PI / 2 + 0.05, 1, -0.3);
  woods[1].flowers(-16.6, 0, 11.6, 40, 5, 2.4, ["poppies", "daisies", "lavender"], 0.55);
  tree(-15.4, 13.4, 1, "far");
  // East: an orchard with bees behind, and somebody's Sunday in front
  for (const [x, z, size] of [[29.6, -26, 0.95], [33, -23.4, 0.85], [29.4, -19.8, 0.9], [32.9, -16.8, 1], [29.7, -13.4, 0.85]]) tree(x, z, size, "far");
  for (let i = 0; i < 70; i++) woods[0].stand(i % 6 ? "grass" : "daisies", 28 + random() * 6, 0, -28 + random() * 17, 0.5 + random() * 0.25);
  for (const [i, z] of [-10.4, -9.2, -8].entries()) place("hive", 33.6 - i * 0.3, z, -Math.PI / 2 + i * 0.1);
  block(parts[1], [3.6, 0.06, 4.4], PAVING, [33.4, 0, 6.4]);
  place("parasol", 33, 6.5, 0.3);
  for (const [x, z, turn] of [[32.2, 7.2, 2.2], [32.4, 5.6, 0.7], [33.9, 7.3, -2.4]]) place("garden-chair", x, z, turn);
  place("pool", 29.8, 3.4, 1, 1.15);
  place("trampoline", 30.2, -2.2);
  tree(29.6, 11.6, 1.05, "far");
  bed(31, 14.4, 6, 1.4);
  woods[1].flowers(31, 0.08, 14.4, 38, 5.6, 1, ["poppies", "daisies", "lavender"], 0.55);
  // What grows up the bare walls
  for (const [x, z, out, wide, high] of [[-20.7, 9.4, 1, 2.6, 3.8], [-20.7, 11.2, 1, 1.6, 2.2], [35.1, 9.7, -1, 2.4, 3.6], [35.1, 2.6, -1, 1.8, 2]] as const) woods[1].climb(x, z, out, wide, high);

  /* ---------- the church, a pitch, and gardens to let ---------- */

  homes.take(prop(spot(-13, -63), "town/church", [0, -DEEP, 0]), 0.9);
  strip(land, between({ x: -13, z: -39.4 }, { x: -13, z: -49 }), [[-1.1, 0], [0, 0.03], [1.1, 0]], "gravel #a8977a");
  const yard = [[-14.6, -39.6], [-31, -39.6], [-31, -83], [5, -83], [5, -39.6], [-11.4, -39.6]].map(([x, z]) => ({ x, z }));
  for (let i = 1; i < yard.length; i++) strip(parts[0], between(yard[i - 1], yard[i]), [[-0.2, -0.1], [-0.2, 1.1], [0, 1.25], [0.2, 1.1], [0.2, -0.1]], WALL);
  for (let i = 0; i < 46; i++) {
    const [x, z] = [(i % 2 ? -29 : -5.5) + Math.floor(random() * 5) * 2.3, -80 + Math.floor(random() * 11) * 3.5];
    block(parts[0], [0.6, 0.8 + random() * 0.5, 0.14], pick(["stone #a9a08c", "stone #8f8b80", "stone #b9b09c"]), [x, 0.4, z]).rotation.set((random() - 0.5) * 0.16, 0, (random() - 0.5) * 0.12);
  }
  for (const [x, z, size] of [[-27, -43, 1.5], [1.5, -44, 1.7], [-28, -78, 1.8], [2, -79, 1.6], [2.4, -62, 1.3]]) tree(x, z, size);

  const [left, right, top, bottom] = [7, 18, -69, -41];
  for (const x of [left, right]) block(land, [0.09, 0.02, bottom - top], LINE, [x, -0.062, (top + bottom) / 2]);
  for (const z of [top, (top + bottom) / 2, bottom]) {
    block(land, [right - left, 0.02, 0.09], LINE, [(left + right) / 2, -0.062, z]);
    if (z === top || z === bottom)
      for (const [size, at] of [[[0.09, 2, 0.09], [-1.8, 1]], [[0.09, 2, 0.09], [1.8, 1]], [[3.69, 0.09, 0.09], [0, 2]]] as const) block(parts[0], [...size], "gloss #e2ddcf", [(left + right) / 2 + at[0], at[1], z]);
  }

  for (let i = 0; i < 24; i++) {
    const [x, z] = [30 + (i % 6) * 5, 56.4 + Math.floor(i / 6) * 5.6];
    if (i % 5 === 3) {
      painted(prop(parts[1], `town/${i % 2 ? "shed" : "greenhouse"}`, [x, -0.3, z], pick([0, Math.PI / 2])), { boards: pick(SHEDS) });
      continue;
    }
    block(land, [3.8, 0.16, 4.2], pick(["soil #5e5143", "soil #6a5a49", "soil #54483b"]), [x, 0, z]);
    for (let r = 0, high = 0; r < 4; r++) if ((high = 0.1 + random() ** 3 * 1.2) > 0.12) strip(parts[1], between({ x: x - 1.5 + r, z: z - 1.8 }, { x: x - 1.5 + r, z: z + 1.8 }, 1.2), [[-0.34, 0], [-0.2, high], [0.2, high], [0.34, 0]], pick(["grass #5a7038", "grass #74803f", "grass #47603a", "grass #8a8a4a"]), 0.3);
  }

  /* ---------- river, fields and woods ---------- */

  const river = between({ x: -EDGE, z: 0 }, { x: EDGE, z: 0 }, 8).map(({ x }) => ({ x, z: riverAt(x) }));
  strip(land, river, [[-4.6, 0.03], [4.6, 0.03]], "glass #3d4b43");
  for (const s of [-1, 1]) strip(land, beside(river, s * 6.4), [[-2.4, -0.1], [-0.6, 0.45], [0.6, 0.45], [2.4, -0.1]], "grass #5b6a3e");
  const [end, start] = [lines[4].points.at(-1)!, lines[5].points[0]];
  prop(parts[1], "town/bridge", [(end.x + start.x) / 2, -0.6, (end.z + start.z) / 2], Math.atan2(start.x - end.x, start.z - end.z));
  for (let i = 0; i < 60; i++) {
    const x = -120 + random() * 250;
    if (Math.abs(x + 20.5) < 7) continue;
    const z = riverAt(x) + pick([-1, 1]) * (4.2 + random() * 0.7);
    prop(spot(x, z), "town/reeds", [0, 0, 0], random() * 6, 0.8 + random() * 0.6);
    if (i % 5 === 0) tree(x, z + Math.sign(z - riverAt(x)) * 4, 1.3 + random(), "far");
  }
  for (const { x, z } of river) plot(x, z, 0, 8, 19, true);

  const [FIELD, ACROSS, STEPS] = [55, 12, 5];
  const corner = (i: number, k: number) => {
    const at = seeded(i * 7919 + k * 104729 + 17);
    const shift = () => (at() - 0.5) * 26;
    shift(), shift();
    const [x, z] = [shift(), shift()];
    return { x: -EDGE + i * FIELD + (i % ACROSS ? x : 0), z: -EDGE + k * FIELD + (k % ACROSS ? z : 0) };
  };
  const lerp = (a: Spot2, b: Spot2, k: number) => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
  const outside = (at: Spot2) => far(at) > 135;
  for (let i = 0; i < ACROSS; i++)
    for (let k = 0; k < ACROSS; k++) {
      const [a, b, c, d] = [corner(i, k), corner(i + 1, k), corner(i, k + 1), corner(i + 1, k + 1)];
      const inside = (u: number, v: number) => lerp(lerp(a, b, u), lerp(c, d, u), v);
      const middle = inside(0.5, 0.5);
      const wood = outside(middle) && (i * 5 + k * 3) % 9 === 4;
      const shape = new T.PlaneGeometry(1, 1, STEPS, STEPS);
      const { position, uv } = shape.attributes;
      const [dx, dz] = [Math.cos(i * 2.4 + k), Math.sin(i * 2.4 + k)]; // which way it is ploughed
      for (let n = 0; n < position.count; n++) {
        const at = inside((n % (STEPS + 1)) / STEPS, Math.floor(n / (STEPS + 1)) / STEPS);
        const high = ground(at.x, at.z);
        position.setXYZ(n, at.x, high - (high ? 0.17 : 0.07), at.z); // so that streets stay on top of slopes
        uv.setXY(n, (at.x * dx - at.z * dz) / 26, (at.x * dz + at.z * dx) / 26);
      }
      shape.computeVertexNormals();
      const crop = wood ? "grass #4d5a35" : outside(middle) ? pick(FIELDS) : GRASS;
      shape.userData.metres = crop.startsWith("planks"); // boards of four metres look like rows from here
      add(parts[side(middle.x, middle.z)], shape, crop, [0, 0, 0]);
      if (wood)
        for (let n = 0; n < 49; n++) {
          const at = inside(((n % 7) + random()) / 7, (Math.floor(n / 7) + random()) / 7);
          if (!plot(at.x, at.z, 0, 5, 5, true)) continue;
          if (n % 3) clump(at.x, at.z, 1.7 + random() * 1.2);
          else tree(at.x, at.z, 2.8 + random() * 1.6, random() < 0.8 ? "pine" : "far");
        }
      // Hedgerows with a tree here and there
      for (const [from, to] of [[a, b], [a, c]]) {
        if (!outside(lerp(from, to, 0.5))) continue;
        for (const run of runs(Array.from({ length: STEPS + 1 }, (_, n) => lerp(from, to, n / STEPS)), ({ x, z }) => !plot(x, z, 0, 1, 1))) {
          strip(parts[side(run[0].x, run[0].z)], run, [[-0.9, -0.2], [-0.6, 1.5], [0.6, 1.6], [0.9, -0.2]], HEDGE, 0.25);
          for (let n = 1; n < run.length; n++)
            for (let m = 0; m < 3; m++) {
              const { x, z } = lerp(run[n - 1], run[n], random());
              if (far({ x, z }) > 150) random() < 0.55 && clump(x, z, 0.8 + random() * 1.3);
              else if (random() < 0.05) tree(x, z, 1.4 + random() * 1.1, "far");
            }
        }
      }
    }

  // Wires along the road behind the yard
  const poles = beside(lines[1].points, -(BACK.half + BACK.walk + 0.5)).filter((at, i) => i % 11 === 0 && far(at) < 190);
  for (const [i, { x, z }] of poles.entries()) {
    const pole = spot(x, z);
    rod(pole, 0.13, 7.6, "bark #6b5b4c", [0, 3.8, 0], 0.09, 6);
    block(pole, [0.1, 0.12, 1.7], "wood #5d4c3d", [0, 7.1, 0]);
    const next = poles[i + 1];
    if (next) for (const s of [-0.75, 0, 0.75]) {
      const [a, b] = [new T.Vector3(x, ground(x, z) + 7.25, z + s), new T.Vector3(next.x, ground(next.x, next.z) + 7.25, next.z + s)];
      const sag = new T.QuadraticBezierCurve3(a, a.clone().lerp(b, 0.5).setY((a.y + b.y) / 2 - 1.6), b);
      add(parts[side(x, z)], new T.TubeGeometry(sag, 4, 0.014, 3), "rubber #2d2c2b", [0, 0, 0]);
    }
  }

  for (const wood of woods) settle(wood.done());
  for (const part of [...parts, land]) merge(part, paints.outside);
  homes.done(room, behind);
  // Nothing here moves: it gets its shadows from the wide map
  for (const part of parts)
    part.traverse((node) => {
      node.castShadow = false;
      node.userData.still = true;
    });
  land.traverse((node) => (node.castShadow = false));

  const lane = curve(BACK);
  const shade = new T.MeshBasicMaterial({ map: blob(), color: "#000000", transparent: true, depthWrite: false, opacity: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  const under = new T.PlaneGeometry(5.6, 2.7).rotateX(-Math.PI / 2);
  const cars = ([["suv", COATS[4], 8, 1.45, 0], ["hatch", COATS[5], -7, -1.45, 260]] as const).map(([kind, coat, speed, across, start]) => {
    const car = group(room, [0, 0, 0]);
    car.userData.moves = true;
    painted(prop(car, `town/${kind}`, [0, 0.03, 0]), { gloss: coat });
    const body = merge(car, paints.outside);
    body.castShadow = false;
    body.userData.ground = true; // leaves no dark spot where it starts (light.ts)
    // Its wheels turn, all four in one draw call
    const { r, wheel } = CARS[kind];
    const spots = wheelsOf(CARS[kind]);
    const [wheels] = scatter(car, `town/${wheel}`, paints.outside, spots.map(({ x, z }) => ({ at: [x, 0.03, z] })));
    if (wheels) wheels.castShadow = false;
    add(car, under, shade, [0, 0.05, 0]).castShadow = false; // the sun's shadows only know what stands still
    return { car, wheels, spots, r, speed, across, start };
  });
  const hub = new T.Object3D();
  const below = new T.Matrix4().makeTranslation(0, -RIM, 0); // wheels are made to stand, but turn round their middle
  const [at, ahead, long] = [new T.Vector3(), new T.Vector3(), lane.getLength()];
  return {
    tick(seconds: number) {
      for (const { car, wheels, spots, r, speed, across, start } of cars) {
        const u = T.MathUtils.euclideanModulo(start + speed * seconds, long) / long;
        lane.getPointAt(u, at);
        lane.getTangentAt(u, ahead);
        const [x, z] = [at.x - ahead.z * across, at.z + ahead.x * across];
        car.position.set(x, ground(x, z), z);
        const [nx, nz] = [Math.sign(speed) * ahead.x, Math.sign(speed) * ahead.z];
        car.rotation.set(-lean(x, z, -nz, nx), -Math.atan2(nz, nx), lean(x, z, nx, nz), "YXZ"); // all wheels on the road, on hills too
        hub.scale.setScalar(r / RIM);
        for (let i = 0; i < 4; i++) {
          const { x, z, turn } = spots[i];
          hub.position.set(x, r + 0.03, z);
          hub.rotation.set(0, turn, ((turn ? 1 : -1) * Math.abs(speed) * seconds) / r, "YXZ");
          hub.updateMatrix();
          wheels?.setMatrixAt(i, hub.matrix.multiply(below));
        }
        if (wheels) wheels.instanceMatrix.needsUpdate = true;
      }
      // The shops have their lights on all day
      behind.emissiveIntensity = 0.5 + 2.5 * T.MathUtils.smoothstep(paints.panes.color.r, 0.2, 0.8);
    },
  };
}
