// Trees, bushes, flowers, grass and pot plants. Leaves are pictures of real ones (art/foliage.py) on many small cards.
import * as T from "three";
import { add, group, rod, seeded, type Vec3 } from "./kit";
import { WORLD } from "./plan";
import { scenery } from "./surface";

/** Where each picture is in leaves.webp: column and row of sixteen cells. */
const CELLS = {
  lime: [[0, 0], [1, 0]], hedge: [[2, 0]], spruce: [[3, 0]],
  poppies: [[0, 1]], daisies: [[1, 1]], plant: [[2, 1]], birch: [[3, 1]],
  apple: [[0, 2]], maple: [[1, 2]], grass: [[2, 2]], cabbage: [[3, 2]],
  litter: [[0, 3]], clover: [[1, 3]], lavender: [[2, 3]], beans: [[3, 3]],
} as const;
export type Cell = keyof typeof CELLS;

/** Seconds, for everything that sways. It stands still for people who want less motion. */
export const wind = { value: 0 };
/** Where you are: grass grows round you, and leaves between you and the camera make way. */
export const you = { value: new T.Vector3() };

// For its shadow a leaf is looked up once for each spot. What lies at a slant took up to four looks: twice the work, for the same shadow
T.ShaderLib.depth.fragmentShader = T.ShaderLib.depth.fragmentShader.replace("#include <map_fragment>", `
  #ifdef USE_MAP
    vec2 texels = vMapUv * vec2(textureSize(map, 0)), across = dFdx(texels), down = dFdy(texels);
    diffuseColor *= textureLod(map, vMapUv, 0.25 * log2(max(1e-9, dot(across, across) * dot(down, down))));
  #endif`);

let paints: Record<"inside" | "outside", T.MeshStandardMaterial> | undefined;
/** The two materials of all leaves: one in the light of the rooms, one in that of the sky. */
export function leafPaints() {
  if (!paints) {
    const make = (outside: boolean) => {
      const material = new T.MeshStandardMaterial({
        map: scenery.leaves, vertexColors: true, roughness: outside ? 0.72 : 0.5, side: T.DoubleSide, alphaTest: 0.42, alphaToCoverage: true,
      });
      material.userData.leaves = true;
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { wind, you });
        shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float wind;\nuniform vec3 you;\nvarying vec3 vYou;").replace(
          "#include <begin_vertex>",
          outside
            ? `#include <begin_vertex>
              vYou = (viewMatrix * vec4(you, 1.0)).xyz;
              vec3 stands = (modelMatrix * vec4(transformed, 1.0)).xyz;
              float gust = 0.6 + 0.4 * sin(wind * 0.35 + stands.x * 0.05);
              transformed += vec3(sin(wind * 1.1 + stands.x * 0.6 + stands.y), 0.5 * sin(wind * 1.7 + stands.z), cos(wind * 0.9 + stands.z * 0.7))
                * 0.045 * gust * min(1.0, stands.y * 0.5);
              transformed.xz += sin(wind * 4.3 + stands.xz * 5.0 + stands.y * 3.0) * 0.012 * gust;`
            : "#include <begin_vertex>",
        );
        // Far away a card is mostly the gaps between its leaves: thicken them, or trees thin out
        shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
          vec2 texels = vMapUv * 2048.0;
          diffuseColor.a *= 1.0 + 0.3 * max(0.0, 0.5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels)))));`);
        // Lit as the whole crown, not as single cards, and a little from behind as well, because light gets through leaves:
        // against the sun they glow. No shine: seen from behind, that normal would make the leaves grey
        if (outside)
          shader.fragmentShader = shader.fragmentShader
            .replace("#include <common>", "#include <common>\nvarying vec3 vYou;")
            .replace("#include <alphatest_fragment>", `
              // Leaves make way when they come between the camera and you, or into your face
              float along = clamp(dot(-vViewPosition, vYou) / dot(vYou, vYou), 0.0, 1.0);
              float clear = smoothstep(0.9, 1.7, length(vViewPosition + vYou * along) + 9.0 * smoothstep(0.8, 1.0, along));
              diffuseColor.a *= min(clear, smoothstep(0.8, 2.2, vViewPosition.z));
              // A card seen from its edge would be a streak
              vec3 flatly = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
              diffuseColor.a *= smoothstep(0.08, 0.38, abs(dot(flatly, normalize(vViewPosition))));
              #include <alphatest_fragment>`)
            .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal + 0.45 * directionalLights[0].direction);\nvec3 nonPerturbedNormal = normal;")
            .replace("#include <aomap_fragment>", `
              reflectedLight.directSpecular = reflectedLight.indirectSpecular = vec3(0.0);
              float against = max(0.0, dot(normalize(-vViewPosition), directionalLights[0].direction));
              reflectedLight.indirectDiffuse *= vec3(1.9, 1.8, 1.8);
              reflectedLight.directDiffuse *= 1.0 + against * against * vec3(0.8, 0.8, 0.2);`);
      };
      material.customProgramCacheKey = () => `leaves ${outside}`;
      return material;
    };
    paints = { inside: make(false), outside: make(true) };
  }
  return paints;
}

type Cards = { spots: number[]; normals: number[]; uvs: number[]; colors: number[] };
const empty = (): Cards => ({ spots: [], normals: [], uvs: [], colors: [] });

/** One picture with its lower edge at `foot`. `up` and `side` are the full height and half the width; `from` is what it bends away from. */
function card(to: Cards, cell: readonly [number, number], foot: T.Vector3, up: T.Vector3, side: T.Vector3, from: T.Vector3 | null, shade: [root: number, tip: number], tint: T.Color) {
  const corner = [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]];
  const n = new T.Vector3();
  for (const [s, t] of corner) {
    const p = foot.clone().addScaledVector(side, s).addScaledVector(up, t);
    if (from) n.copy(p).sub(from).normalize();
    else n.set(0, 1, 0);
    to.spots.push(p.x, p.y, p.z);
    to.normals.push(n.x, n.y, n.z);
    to.uvs.push((cell[0] + 0.5 + s * 0.495) / 4, (cell[1] + 1 - t * 0.99 - 0.005) / 4);
    const k = shade[t];
    to.colors.push(tint.r * k, tint.g * k, tint.b * k);
  }
}

function leafMesh(to: T.Object3D, cards: Cards, where: "inside" | "outside" = "outside") {
  const geometry = new T.BufferGeometry();
  for (const [name, list, size] of [["position", cards.spots, 3], ["normal", cards.normals, 3], ["uv", cards.uvs, 2], ["color", cards.colors, 3]] as const)
    geometry.setAttribute(name, new T.Float32BufferAttribute(list, size));
  return add(to, geometry, leafPaints()[where], [0, 0, 0]);
}

type Lump = [x: number, y: number, z: number, radius: number];
/** Every spray a little warmer or greener, lighter or darker than the next. */
const tinted = (tint: string, random: () => number) => {
  const { r, g, b } = new T.Color(tint);
  const [warm, bright] = [(random() - 0.5) * 0.22, 0.86 + random() * 0.3];
  return new T.Color((r + warm) * bright, g * bright, (b - warm * 0.4) * bright);
};

/** Sprays all over some lumps, darker inside and below. `flat` squashes them, `count` is for one square metre. */
function leafy(to: Cards, lumps: Lump[], o: { cell: Cell; size: number; count: number; tint: string; flat?: number; seed: number }) {
  const random = seeded(o.seed);
  const low = Math.min(...lumps.map(([, y, , r]) => y - r * (o.flat ?? 1)));
  const high = Math.max(...lumps.map(([, y, , r]) => y + r * (o.flat ?? 1)));
  const middle = new T.Vector3();
  for (const [x, y, z] of lumps) middle.add(new T.Vector3(x, y, z).multiplyScalar(1 / lumps.length));
  for (const [x, y, z, r] of lumps) {
    const centre = new T.Vector3(x, y, z);
    const count = Math.max(8, Math.round(4 * Math.PI * r * r * o.count));
    for (let i = 0; i < count; i++) {
      const up = 1 - (2 * (i + 0.5)) / count; // evenly round the lump, along a spiral
      const a = i * 2.39996 + random() * 0.5;
      const across = Math.sqrt(1 - up * up);
      const out = new T.Vector3(Math.cos(a) * across, up, Math.sin(a) * across);
      const deep = i % 4 === 0 ? 0.55 : 0.8 + random() * 0.22;
      const at = centre.clone().addScaledVector(out, r * deep);
      at.y = y + (at.y - y) * (o.flat ?? 1);
      const facing = out.clone().add(new T.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(1.3)).normalize();
      const side = new T.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).cross(facing).normalize();
      const size = o.size * (0.8 + random() * 0.45);
      const along = facing.clone().cross(side).multiplyScalar(size);
      const shade = (0.62 + 0.38 * T.MathUtils.smoothstep((at.y - low) / (high - low), 0, 0.85)) * (deep < 0.6 ? 0.5 : 1);
      card(to, CELLS[o.cell][i % CELLS[o.cell].length], at.clone().addScaledVector(along, -0.5), along, side.multiplyScalar(size / 2), centre.clone().lerp(middle, 0.45), [shade, shade], tinted(o.tint, random));
    }
  }
}

/** A trunk or branch along some points, getting thinner. */
function limb(to: T.Object3D, points: Vec3[], from: number, till: number, sides: number, flare: number, bark: string) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  const rings = sides < 6 ? points.length : points.length * 2;
  const { normals, binormals } = curve.computeFrenetFrames(rings);
  const long = curve.getLength();
  const [spots, facing, uvs, index]: number[][] = [[], [], [], []];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const at = curve.getPointAt(t);
    const r = from + (till - from) * t + flare * from * Math.exp(-t * long * 5);
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const n = normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(binormals[i], Math.sin(a));
      const knobbly = 1 + Math.sin(a * 3 + i * 0.9) * 0.05 + flare * Math.exp(-t * long * 5) * Math.sin(a * 5) * 0.22;
      const p = at.clone().addScaledVector(n, r * knobbly);
      spots.push(p.x, p.y, p.z);
      facing.push(n.x, n.y, n.z);
      uvs.push((k / sides) * Math.max(1, Math.round((from * Math.PI * 2) / 1.1)) * 1.1, t * long);
      if (i < rings && k < sides) {
        const c = i * (sides + 1) + k;
        index.push(c, c + 1, c + sides + 1, c + 1, c + sides + 2, c + sides + 1);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(spots, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(facing, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.userData.metres = true;
  return add(to, geometry, bark, [0, 0, 0]);
}

const GREENS = ["#ffffff", "#e8f4e0", "#fff6da", "#dfe9dc"]; // over the green of the leaves themselves

type Sort = {
  cell: Cell; bark: string; tint: string;
  /** Of a tree of size 1: how high it is, where its crown starts, and how far that reaches. */
  high: number; from: number; wide: number;
  /** How thick the trunk is, how long one spray, how many limbs, and how much its twigs hang. */
  trunk: number; spray: number; limbs: number; hang: number;
};
const SORTS = {
  lime: { cell: "lime", bark: "bark #75695a", tint: "#eef2e0", high: 6, from: 1.9, wide: 2.1, trunk: 0.15, spray: 1.05, limbs: 13, hang: 0.1 },
  maple: { cell: "maple", bark: "bark #7d6d5c", tint: "#fffbe8", high: 5.2, from: 1.8, wide: 2.2, trunk: 0.14, spray: 1, limbs: 12, hang: 0 },
  birch: { cell: "birch", bark: "bark #cfc9bb", tint: "#ffffff", high: 6.6, from: 1.7, wide: 1.45, trunk: 0.09, spray: 1.15, limbs: 15, hang: 0.75 },
  apple: { cell: "apple", bark: "bark #6d6156", tint: "#ffffff", high: 3.5, from: 1.35, wide: 1.9, trunk: 0.13, spray: 0.85, limbs: 10, hang: 0.25 },
  old: { cell: "lime", bark: "bark #6f6354", tint: "#e6ecd8", high: 9.4, from: 3.1, wide: 4.5, trunk: 0.47, spray: 1.25, limbs: 20, hang: 0.2 },
} satisfies Record<string, Sort>;
const up = new T.Vector3(0, 1, 0);

/** Limbs all round the trunk, side branches on them, and sprays of leaves on those: so there are gaps, and wood shows in them. */
function grow(wood: T.Object3D, cards: Cards, [x, z]: [number, number], size: number, seed: number, sort: keyof typeof SORTS) {
  const o: Sort = SORTS[sort];
  const random = seeded(seed);
  const any = (by = 1) => new T.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(by * 2);
  const base = new T.Vector3(x, 0, z);
  const branch = (points: T.Vector3[], from: number, till: number, sides: number, flare = 0) => limb(wood, points.map((p) => p.toArray()), from, till, sides, flare, o.bark);
  const lean = any(0.05 * o.high * size).setY(0);
  const trunk = (t: number) => base.clone().addScaledVector(up, (t * 0.9 * o.high - 0.12) * size).addScaledVector(lean, Math.sin(t * 2.4));
  branch([0, 0.2, 0.45, 0.7, 1].map(trunk), o.trunk * size, o.trunk * size * 0.16, sort === "old" ? 16 : 8, 0.5);
  const middle = trunk((o.from + o.high) / 2 / o.high);
  const tall = ((o.high - o.from) / 2) * size;

  const sprayAt = (at: T.Vector3, way: T.Vector3, long: number) => {
    const out = at.clone().sub(middle).divide(new T.Vector3(o.wide * size, tall, o.wide * size));
    const far = Math.min(1, out.length());
    const facing = out.multiply(new T.Vector3(1, 0.8, 1)).add(any(0.9)).normalize();
    // Every which way, or they would lie like the teeth of a comb; smaller at the edge, or it would look torn
    const along = way.clone().normalize().add(any(0.95)).setY(way.y + any(0.5).y - o.hang * (0.4 + random())).normalize();
    long *= 1.08 - 0.32 * T.MathUtils.smoothstep(far, 0.6, 1);
    const side = along.clone().cross(facing).normalize().multiplyScalar(long * 0.5);
    const shade = (0.62 + 0.46 * T.MathUtils.smoothstep(far, 0.3, 0.95)) * (0.84 + 0.24 * T.MathUtils.smoothstep((at.y - middle.y) / tall, -1, 0.7));
    const cells = CELLS[o.cell];
    card(cards, cells[Math.floor(random() * cells.length)], at, along.multiplyScalar(long), side, middle.clone().lerp(at, 0.2), [shade * 0.72, shade * 1.05], tinted(o.tint, random));
  };

  for (let i = 0; i < o.limbs; i++) {
    const t = (i + random() * 0.6) / o.limbs; // from the lowest to the top
    const start = trunk(T.MathUtils.lerp(o.from / o.high, 0.97, t ** 0.9));
    const a = i * 2.4 + random() * 0.7 + seed;
    const reach = o.wide * size * Math.sqrt(1 - Math.max(0, t * 1.06 - 0.12) ** 2.2) * (0.78 + random() * 0.32);
    const rise = (0.2 + t * 0.75) * reach * (1 - o.hang * 0.25) + 0.12 * tall;
    const point = (k: number) => start.clone().add(new T.Vector3(Math.cos(a + k * 0.25) * reach * k, rise * k ** 0.8 - o.hang * 0.35 * reach * k * k, Math.sin(a + k * 0.25) * reach * k));
    const thick = o.trunk * size * (0.46 - 0.3 * t);
    branch([start, point(0.35), point(0.7), point(1)], thick, thick * 0.2, sort === "old" ? 6 : 5);
    const sides = sort === "old" ? 10 : 6;
    for (let k = 0; k < sides; k++) {
      const along = 0.28 + (0.72 * (k + random() * 0.5)) / sides;
      const at = point(along);
      const turn = a + (k % 2 ? 1 : -1) * (0.5 + random() * 0.7);
      const way = new T.Vector3(Math.cos(turn), 0.25 + random() * 0.5, Math.sin(turn));
      const long = reach * (0.5 - along * 0.22) * (0.7 + random() * 0.5);
      const end = at.clone().addScaledVector(way, long);
      if (sort === "old" || k % 2) branch([at, at.clone().lerp(end, 0.5).addScaledVector(up, long * 0.08), end], thick * 0.32, 0.008 * size, 3);
      const sprays = Math.max(2, Math.round((long / size) * (sort === "old" ? 4 : 4.6)));
      for (let n = 0; n < sprays; n++) sprayAt(at.clone().lerp(end, (n + 0.6) / sprays), way, o.spray * size ** 0.6 * (0.75 + random() * 0.45));
    }
    sprayAt(point(0.94), point(1).sub(point(0.8)), o.spray * size ** 0.6);
  }
  if (sort !== "old") return;
  for (let i = 0; i < 9; i++) { // roots
    const a = i * 0.7 + random() * 0.4;
    const spot = (r: number, y: number) => base.clone().add(new T.Vector3(Math.cos(a + r * 0.2) * r, y, Math.sin(a + r * 0.2) * r));
    const far = 1.1 + random() * 0.9;
    branch([spot(0.3, 0.5), spot(0.56, 0.16), spot(far * 0.75, 0.035), spot(far, -0.09)], 0.17, 0.05, 6);
  }
}

/** Many plants, drawn as one mesh. */
export function planting(to: T.Object3D, shadows: boolean) {
  const cards = empty();
  const flat = empty();
  const random = seeded(19);
  const white = new T.Color("#ffffff");
  let seed = 100;
  /** Pictures that stand crosswise on a spot: flowers, long grass, beans. */
  function stand(cell: Cell, x: number, y: number, z: number, size: number, tint = "#ffffff", high = size) {
    const a = random() * 3.14;
    const lean = () => (random() - 0.5) * 0.2 * high;
    for (const turn of [0, 1.57])
      card(cards, CELLS[cell][0], new T.Vector3(x, y - 0.02, z), new T.Vector3(lean(), high, lean()), new T.Vector3(Math.cos(a + turn), 0, Math.sin(a + turn)).multiplyScalar(size / 2), null, [0.6, 1.1], tint === "#ffffff" ? white : tinted(tint, random));
  }
  return {
    stand,
    /** A picture that lies on the ground: clover, fallen leaves. */
    lie(cell: Cell, x: number, y: number, z: number, size: number, bright = 1.2) {
      const a = random() * 6.28;
      const along = new T.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(size);
      card(flat, CELLS[cell][0], new T.Vector3(x, y + random() * 0.01, z).addScaledVector(along, -0.5), along, new T.Vector3(-along.z / 2, 0, along.x / 2), null, [bright, bright], white);
    },
    /** A cabbage, or another plant that is a rosette of broad leaves. */
    rosette(x: number, y: number, z: number, size: number, tint = "#ffffff") {
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4 + random();
        const open = 1 - i / 13; // the first ones lie flat, the last ones close the heart
        const out = new T.Vector3(Math.cos(a), 0, Math.sin(a));
        const way = out.clone().multiplyScalar(open).addScaledVector(up, 1.15 - open).normalize().multiplyScalar(size * (0.42 + open * 0.2));
        const side = new T.Vector3(-out.z, 0, out.x).multiplyScalar(size * (0.2 + open * 0.12));
        const foot = new T.Vector3(x, y + 0.02 + (1 - open) * size * 0.16, z).addScaledVector(out, size * 0.05);
        card(cards, CELLS.cabbage[0], foot, way, side, foot.clone().addScaledVector(up, -size * 0.6), [0.5 + 0.2 * open, 0.8 + 0.35 * open], tinted(tint, random));
      }
    },
    bush(x: number, z: number, wide: number, deep: number, high: number) {
      const count = Math.max(1, Math.round(wide / 0.5));
      const lumps = Array.from({ length: count }, (_, i): Lump => [
        x + ((i + 0.5) / count - 0.5) * wide, high * (0.42 + random() * 0.16), z + (random() - 0.5) * 0.2 * deep, (deep / 2) * (0.82 + random() * 0.3),
      ]);
      leafy(cards, lumps, { cell: "hedge", size: 0.5, count: 13, tint: GREENS[Math.floor(random() * 4)], flat: high / deep, seed: seed++ });
    },
    /** Trees on a far hill: a few big sprays, more shape than leaves. */
    clump(x: number, z: number, size: number) {
      leafy(cards, [[x, 1.5 * size, z, 1.6 * size]], { cell: random() < 0.5 ? "hedge" : "lime", size: 2.4 * size, count: 0.3 / size ** 2, flat: 0.85 + random() * 0.4, tint: GREENS[Math.floor(random() * 4)], seed: seed++ });
    },
    /** Leaves over a hedge between two points, `high` above them. */
    cover(from: Vec3, to: Vec3, deep: number, high: number, count: number, size = 0.5) {
      const [a, b] = [new T.Vector3(...from), new T.Vector3(...to)];
      const out = b.clone().sub(a).cross(up).normalize();
      const tint = GREENS[Math.floor(random() * 4)];
      for (let i = 0; i < count; i++) {
        const round = random() * Math.PI; // from the foot of one side over the top to the other
        const at = a.clone().lerp(b, random()).addScaledVector(out, (Math.cos(round) * deep) / 2);
        const core = at.clone().setY(at.y + high * 0.4);
        const t = Math.sin(round) ** 0.5 * (0.88 + random() * 0.24);
        at.y += t * high;
        const facing = out.clone().multiplyScalar(Math.cos(round)).addScaledVector(up, t).add(new T.Vector3(random() - 0.5, random() - 0.5, random() - 0.5)).normalize();
        const along = new T.Vector3(random() - 0.5, random() - 0.2, random() - 0.5).cross(facing).normalize().multiplyScalar(size * (0.75 + random() * 0.5));
        const side = along.clone().cross(facing).multiplyScalar(0.5);
        card(cards, CELLS.hedge[0], at.addScaledVector(along, -0.5), along, side, core, [0.7 + 0.35 * t, 0.75 + 0.4 * t], tinted(tint, random));
      }
    },
    /** Something that climbs up a wall that faces `out` along x, highest in its middle. */
    climb(x: number, z: number, out: 1 | -1, wide: number, high: number) {
      const tint = GREENS[Math.floor(random() * 4)];
      for (let i = 0; i < wide * high * 12; i++) {
        const u = random() * 2 - 1;
        const at = new T.Vector3(x + out * (0.03 + random() * 0.13), random() * high * (1 - 0.8 * Math.abs(u) ** 1.4), z + (u * wide) / 2);
        const facing = new T.Vector3(out, random() * 0.7, random() - 0.5).normalize();
        const along = new T.Vector3(0, 1, random() * 2 - 1).cross(facing).normalize().multiplyScalar(0.4 + random() * 0.25);
        const side = along.clone().cross(facing).multiplyScalar(0.5);
        card(cards, CELLS.hedge[0], at.clone().addScaledVector(along, -0.5), along, side, at.clone().setX(x - out * 0.3), [0.75, 1.05], tinted(tint, random));
      }
    },
    flowers(x: number, y: number, z: number, count: number, wide: number, deep: number, cells: Cell[] = ["poppies", "daisies"], size = 0.5) {
      for (let i = 0; i < count; i++)
        stand(cells[Math.floor(random() * cells.length)], x + (random() - 0.5) * wide, y, z + (random() - 0.5) * deep, size * (0.8 + random() * 0.4));
    },
    /** A tree whose trunk joins `wood`. */
    tree: (wood: T.Object3D, x: number, z: number, size: number, sort: keyof typeof SORTS) => grow(wood, cards, [x, z], size, seed++, sort),
    /** A simple tree for far away; its trunk joins `wood`. */
    far(wood: T.Object3D, x: number, z: number, size: number) {
      rod(wood, 0.13 * size, 2.6 * size, "bark #75695a", [x, 1.3 * size, z], 0.07 * size, 5);
      const slim = 0.75 + random() * 0.35;
      const lumps = ([[0, 3.1, 0, 1.05], [0.1, 4.1, 0.1, 0.75], [0.75, 2.6, 0.4, 0.75], [-0.7, 2.75, -0.3, 0.8], [0.1, 2.5, -0.75, 0.65]] as Lump[]).map(
        ([px, py, pz, r]): Lump => [x + (px * slim + (random() - 0.5) * 0.4) * size, (py + (random() - 0.5) * 0.4) * size, z + (pz * slim + (random() - 0.5) * 0.4) * size, r * size * (0.85 + random() * 0.3)],
      );
      leafy(cards, lumps, { cell: random() < 0.6 ? "lime" : "maple", size: 1.3 * size, count: 1.7 / size ** 2, tint: GREENS[Math.floor(random() * 4)], seed: seed++ });
    },
    /** `bare` is where its lowest branches are, 0 to 1 of its height. */
    pine(wood: T.Object3D, x: number, z: number, size: number, bare = 0.16) {
      const high = 4.6 * size;
      rod(wood, 0.13 * size, high * 0.95, "bark #5f5347", [x, high * 0.47, z], 0.02, 5);
      for (let ring = 0; ring < 9; ring++) {
        const t = ring / 9;
        const long = (1.45 * (1 - t) ** 0.85 + 0.2) * size;
        const count = t > 0.7 ? 4 : 6;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * 6.283 + ring * 0.7 + random() * 0.3;
          const out = new T.Vector3(Math.cos(a), -0.32 + t * 0.7, Math.sin(a)).multiplyScalar(long);
          const side = new T.Vector3(-Math.sin(a), (random() - 0.5) * 0.7, Math.cos(a)).multiplyScalar(long * 0.42);
          const foot = new T.Vector3(x, (bare + t * (0.96 - bare)) * high, z);
          card(cards, CELLS.spruce[0], foot, out, side, foot.clone().setY(foot.y - long * 0.5), [0.6, 1.15], tinted("#ffffff", random));
        }
      }
      const top = new T.Vector3(x, high * 0.84, z);
      for (const a of [0, 1.57]) card(cards, CELLS.spruce[0], top, new T.Vector3(0, high * 0.2, 0), new T.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(high * 0.055), null, [1, 1.1], white);
    },
    done() {
      if (flat.spots.length) {
        const low = leafMesh(to, flat);
        low.castShadow = false;
        low.userData.ground = true; // nothing that casts darkness, for light.ts
      }
      const mesh = leafMesh(to, cards);
      mesh.castShadow = shadows;
      return mesh;
    },
  };
}

/** A tree clipped to a cone, `high` metres from its pot. */
export function clipped(to: T.Object3D, [x, y, z]: Vec3, radius: number, high: number) {
  const cards = empty();
  const random = seeded(33);
  const count = 150;
  for (let i = 0; i < count; i++) {
    const t = 1 - Math.sqrt(1 - (i + 0.5) / count); // more where the cone is wide
    const a = i * 2.39996;
    const out = new T.Vector3(Math.cos(a), 0.35, Math.sin(a)).normalize();
    const at = new T.Vector3(x + Math.cos(a) * radius * (1 - t) * 0.86, y + t * high, z + Math.sin(a) * radius * (1 - t) * 0.86);
    const side = out.clone().cross(new T.Vector3(random() - 0.5, random() - 0.5, random() - 0.5)).normalize();
    const size = 0.34 * (1 - t * 0.55);
    const along = side.clone().cross(out).multiplyScalar(size);
    const shade = 0.68 + 0.32 * t;
    card(cards, CELLS.hedge[0], at.clone().addScaledVector(along, -0.5), along, side.multiplyScalar(size / 2), new T.Vector3(x, at.y - radius * 0.3, z), [shade, shade], tinted(GREENS[1], random));
  }
  return leafMesh(to, cards);
}

/** A pot plant about 1 m tall. */
export function plant(to: T.Object3D, at: Vec3, scale = 1) {
  const g = group(to, at, at[0] * 7 + at[2], scale);
  const pot = [[0, 0], [0.115, 0], [0.13, 0.02], [0.165, 0.2], [0.185, 0.205], [0.19, 0.25], [0.175, 0.255], [0.165, 0.22], [0, 0.22]].map(([r, y]) => new T.Vector2(r, y));
  add(g, new T.LatheGeometry(pot, 24), "stone #c8714c", [0, 0, 0]);
  rod(g, 0.164, 0.02, "soil #4a3326", [0, 0.222, 0]);
  // The plant is 0.6 m tall: stretched a little, a big one with a second one turned inside it
  for (const [turn, size, tint] of ([[0, 1.12, "#ffffff"], [2.2, 0.82, "#dfe8d0"]] as const).slice(0, scale < 1.2 ? 1 : 2)) {
    const leaves = scenery.plant.clone();
    const [u, v] = CELLS.plant[0];
    const { uv } = leaves.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (u + uv.getX(i)) / 4, (v + uv.getY(i)) / 4);
    const { r, g: green, b } = new T.Color(tint);
    leaves.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: uv.count }, () => [r, green, b]).flat(), 3));
    const mesh = add(g, leaves, leafPaints().inside, [0, 0.235, 0]);
    mesh.scale.set(size, size * 1.18, size);
    mesh.rotation.y = turn;
  }
  return g;
}

/* ---------- grass ---------- */

/** Blades of grass round you. They grow as high as the first colour of `map` says, a picture of the WORLD from above, and not where there is earth or gravel, the other two. */
export function lawn(to: T.Object3D, map: T.Texture, color: string, few: boolean) {
  const reach = few ? 9 : 12;
  const count = few ? 5000 : 9000;
  const random = seeded(8);
  const [spots, tips]: number[][] = [[], []];
  for (let blade = 0; blade < 7; blade++) {
    const a = blade * 0.9 + random();
    const [x, z] = [Math.cos(a * 2.3) * 0.07, Math.sin(a * 2.3) * 0.07];
    const [lean, high, half] = [0.04 + random() * 0.07, 0.7 + random() * 0.6, 0.0105];
    for (const [s, t] of [[-1, 0], [1, 0], [0, 1]]) {
      spots.push(x + Math.cos(a) * half * s + Math.sin(a) * lean * t, high * t, z + Math.sin(a) * half * s - Math.cos(a) * lean * t);
      tips.push(t);
    }
  }
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(spots, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(spots.map((_, i) => Number(i % 3 === 1)), 3));
  geometry.setAttribute("tip", new T.Float32BufferAttribute(tips, 1));
  geometry.setAttribute("offset", new T.InstancedBufferAttribute(new Float32Array(Array.from({ length: count * 3 }, random)), 3));
  geometry.instanceCount = count;
  const material = new T.MeshStandardMaterial({ color, roughness: 0.85, side: T.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { you, wind, ground: { value: map } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float tip;\nattribute vec3 offset;\nuniform vec3 you;\nuniform float wind;\nuniform sampler2D ground;\nvarying vec3 vBlade;")
      .replace("#include <begin_vertex>", `
        // A carpet that is always under you: tufts that fall behind come back in front. None on paths and the road.
        vec2 at = (offset.xy + floor(you.xz / ${(reach * 2).toFixed(1)} - offset.xy + 0.5)) * ${(reach * 2).toFixed(1)};
        vec3 here = texture2D(ground, (at - vec2(${WORLD.x0.toFixed(1)}, ${WORLD.z0.toFixed(1)})) / vec2(${(WORLD.x1 - WORLD.x0).toFixed(2)}, ${(WORLD.z1 - WORLD.z0).toFixed(2)})).rgb;
        float grows = here.r * 1.25 * (1.0 - smoothstep(0.15, 0.5, here.g)) * (1.0 - smoothstep(0.1, 0.4, here.b));
        grows *= 1.0 - smoothstep(${(reach * 0.6).toFixed(1)}, ${reach.toFixed(1)}, distance(at, you.xz));
        float a = offset.z * 6.28;
        vec3 transformed = vec3(position.x * cos(a) - position.z * sin(a), position.y * grows * (0.1 + 0.13 * fract(offset.z * 7.0)), position.x * sin(a) + position.z * cos(a));
        if (grows < 0.08 || at.y < -30.5) transformed = vec3(0.0, -9.0, 0.0);
        transformed.xz += at + tip * grows * vec2(sin(wind * 1.4 + at.x * 0.7 + at.y * 0.4), cos(wind * 1.1 + at.y * 0.8)) * 0.018;
        vBlade = mix(vec3(0.62, 0.72, 0.5), vec3(1.25, 1.22, 0.95), tip) * (0.82 + 0.36 * fract(offset.z * 31.0));`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBlade;")
      .replace("#include <color_fragment>", "diffuseColor.rgb *= vBlade;")
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;");
  };
  const mesh = add(to, geometry, material, [0, 0, 0]);
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  return mesh;
}
