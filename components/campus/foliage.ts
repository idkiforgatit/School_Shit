// Trees, bushes, flowers, grass and pot plants. Leaves are pictures of real ones (art/foliage.py) on many small cards.
import * as T from "three";
import { add, drawn, group, rod, seeded, type Vec3 } from "./kit";
import { WORLD } from "./plan";
import { scenery } from "./surface";

/** Where each spray is in leaves.webp: column and row of eight cells. */
const CELLS = { tree: [[0, 0], [1, 0]], hedge: [[2, 0]], spruce: [[3, 0]], poppies: [[0, 1]], daisies: [[1, 1]], plant: [[2, 1]] } as const;
type Cell = keyof typeof CELLS;

/** Seconds, for everything that sways. It stands still for people who want less motion. */
export const wind = { value: 0 };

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
        shader.uniforms.wind = wind;
        shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float wind;").replace(
          "#include <begin_vertex>",
          outside
            ? `#include <begin_vertex>
              vec3 stands = (modelMatrix * vec4(transformed, 1.0)).xyz;
              float gust = 0.6 + 0.4 * sin(wind * 0.35 + stands.x * 0.05);
              transformed += vec3(sin(wind * 1.1 + stands.x * 0.6 + stands.y), 0.5 * sin(wind * 1.7 + stands.z), cos(wind * 0.9 + stands.z * 0.7))
                * 0.045 * gust * min(1.0, stands.y * 0.5);
              transformed.xz += sin(wind * 4.3 + stands.xz * 5.0 + stands.y * 3.0) * 0.012 * gust;`
            : "#include <begin_vertex>",
        );
        // Far away a card is mostly the gaps between its leaves: thicken them, or trees thin out
        shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
          vec2 texels = vMapUv * vec2(2048.0, 1024.0);
          diffuseColor.a *= 1.0 + 0.3 * max(0.0, 0.5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels)))));`);
        // Lit as the whole crown, not as single cards, and a little from behind as well, because light gets through leaves
        // No shine: seen from behind, that normal would make the leaves grey
        if (outside)
          shader.fragmentShader = shader.fragmentShader
            .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal + 0.55 * directionalLights[0].direction);\nvec3 nonPerturbedNormal = normal;")
            .replace("#include <aomap_fragment>", "reflectedLight.directSpecular = reflectedLight.indirectSpecular = vec3(0.0);\nreflectedLight.indirectDiffuse *= vec3(1.5, 1.4, 1.5);");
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
    to.uvs.push((cell[0] + 0.5 + s * 0.495) / 4, (cell[1] + 1 - t * 0.99 - 0.005) / 2);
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
const tinted = (tint: string, random: () => number) => new T.Color(tint).offsetHSL((random() - 0.5) * 0.03, 0, (random() - 0.5) * 0.09).multiplyScalar(1.9); // the picture is of leaves in each other's shade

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
export function limb(to: T.Object3D, points: Vec3[], from: number, till: number, sides = 9, flare = 0) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  const rings = Math.max(4, points.length * 3);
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
  return add(to, geometry, "bark #8a6a54", [0, 0, 0]);
}

const GREENS = ["#d9e8b0", "#c3dca0", "#e8e2a0", "#b9d6ac"]; // over the green of the leaves themselves

/** A tree whose trunk joins `to` and whose crown is a mesh of its own in `crowns`, because the camera can get behind it. */
export function tree(to: T.Object3D, crowns: T.Object3D, x: number, z: number, size: number, seed: number) {
  const random = seeded(seed);
  const turn = random() * 6;
  const lumps: Lump[] = [[0, 2.85, 0, 1.12], [0.1, 3.6, -0.1, 0.8], [0.85, 2.5, 0.3, 0.78], [-0.8, 2.6, -0.35, 0.85], [-0.2, 2.45, 0.85, 0.72], [0.25, 2.6, -0.9, 0.72]].map(
    ([px, py, pz, r]) => [px + (random() - 0.5) * 0.3, py + (random() - 0.5) * 0.3, pz + (random() - 0.5) * 0.3, r * (0.9 + random() * 0.2)],
  );
  const wood = group(to, [x, 0, z], turn, size);
  const lean = (random() - 0.5) * 0.3;
  limb(wood, [[0, -0.1, 0], [lean * 0.4, 0.8, 0.03], [lean, 1.7, 0], [lean * 0.6, 2.9, 0]], 0.15, 0.05, 10, 0.55);
  for (const [px, py, pz] of lumps.slice(2)) limb(wood, [[lean * 0.8, 1.45 + random() * 0.3, 0], [px * 0.4, 2.05, pz * 0.4], [px * 0.95, py, pz * 0.95]], 0.065, 0.02, 6);
  const crown = group(crowns, [x, 0, z], turn, size);
  const cards = empty();
  leafy(cards, lumps, { cell: "tree", size: 0.78, count: 4.6, tint: GREENS[Math.floor(random() * 4)], seed: seed + 5 });
  leafMesh(crown, cards);
  return crown;
}

/** The old tree in the yard. */
export function bigTree(trunk: T.Object3D, crown: T.Object3D) {
  limb(trunk, [[0, -0.1, 0], [0.05, 1.2, 0], [-0.05, 2.4, 0.05], [0, 3.6, 0]], 0.4, 0.27, 16, 0.5);
  const lumps: Lump[] = [[0, 6.4, 0, 2.1], [2.1, 5.4, 0.9, 1.6], [-2.1, 5.5, 0.7, 1.65], [0.3, 5.3, -2.2, 1.6], [0.2, 5.1, 2.1, 1.4], [-1.3, 7, -1, 1.4], [1.4, 7.1, 0.4, 1.4], [-1.9, 5, -1.4, 1.2]];
  for (const [x, y, z] of lumps) limb(trunk, [[x * 0.02, 3 + Math.abs(x + z) * 0.05, z * 0.02], [x * 0.4, 4.1, z * 0.4], [x * 0.85, y * 0.93, z * 0.85]], 0.19, 0.04, 8);
  const cards = empty();
  leafy(cards, lumps, { cell: "tree", size: 1.05, count: 3.6, tint: GREENS[0], seed: 71 });
  leafMesh(crown, cards);
}

/** Many plants that never have to hide, drawn as one mesh. */
export function planting(to: T.Object3D, shadows: boolean) {
  const cards = empty();
  const random = seeded(19);
  let seed = 100;
  return {
    bush(x: number, z: number, wide: number, deep: number, high: number) {
      const count = Math.max(1, Math.round(wide / 0.55));
      const lumps = Array.from({ length: count }, (_, i): Lump => [
        x + ((i + 0.5) / count - 0.5) * wide, high * (0.42 + random() * 0.12), z + (random() - 0.5) * 0.12, (deep / 2) * (0.92 + random() * 0.2),
      ]);
      leafy(cards, lumps, { cell: "hedge", size: 0.42, count: 15, tint: GREENS[Math.floor(random() * 4)], flat: high / deep, seed: seed++ });
    },
    flowers(x: number, y: number, z: number, count: number, wide: number, deep: number) {
      for (let i = 0; i < count; i++) {
        const foot = new T.Vector3(x + (random() - 0.5) * wide, y - 0.02, z + (random() - 0.5) * deep);
        const a = random() * 3.14;
        const cell = CELLS[random() < 0.5 ? "poppies" : "daisies"][0];
        const size = 0.3 + random() * 0.1;
        for (const turn of [0, 1.57]) card(cards, cell, foot, new T.Vector3((random() - 0.5) * 0.08, size, (random() - 0.5) * 0.08), new T.Vector3(Math.cos(a + turn), 0, Math.sin(a + turn)).multiplyScalar(size / 2), null, [0.55, 1.05], new T.Color("#ffffff"));
      }
    },
    /** A simple tree for far away; its trunk joins `wood`. */
    far(wood: T.Object3D, x: number, z: number, size: number) {
      rod(wood, 0.16 * size, 2.2 * size, "bark #8a6a54", [x, 1.1 * size, z], 0.1 * size, 5);
      const lumps = ([[0, 2.9, 0, 1.15], [0.6, 2.4, 0.5, 0.8], [-0.7, 2.5, -0.3, 0.8]] as Lump[]).map(([px, py, pz, r]): Lump => [x + px * size, py * size, z + pz * size, r * size]);
      leafy(cards, lumps, { cell: "tree", size: 1.25 * size, count: 1.5 / size, tint: GREENS[Math.floor(random() * 4)], seed: seed++ });
    },
    pine(wood: T.Object3D, x: number, z: number, size: number) {
      const high = 4.6 * size;
      rod(wood, 0.13 * size, high * 0.95, "bark #6b5040", [x, high * 0.47, z], 0.02, 5);
      for (let ring = 0; ring < 9; ring++) {
        const t = ring / 9;
        const long = (1.45 * (1 - t) ** 0.85 + 0.2) * size;
        const count = t > 0.7 ? 4 : 6;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * 6.283 + ring * 0.7 + random() * 0.3;
          const out = new T.Vector3(Math.cos(a), -0.32 + t * 0.7, Math.sin(a)).multiplyScalar(long);
          const side = new T.Vector3(-Math.sin(a), (random() - 0.5) * 0.7, Math.cos(a)).multiplyScalar(long * 0.42);
          const foot = new T.Vector3(x, (0.16 + t * 0.8) * high, z);
          card(cards, CELLS.spruce[0], foot, out, side, foot.clone().setY(foot.y - long * 0.5), [0.6, 1.15], tinted("#d5e6c8", random));
        }
      }
      const top = new T.Vector3(x, high * 0.84, z);
      for (const a of [0, 1.57]) card(cards, CELLS.spruce[0], top, new T.Vector3(0, high * 0.2, 0), new T.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(high * 0.055), null, [1, 1.1], new T.Color("#d5e6c8"));
    },
    done() {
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
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (u + uv.getX(i)) / 4, (v + uv.getY(i)) / 2);
    const { r, g: green, b } = new T.Color(tint);
    leaves.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: uv.count }, () => [r, green, b]).flat(), 3));
    const mesh = add(g, leaves, leafPaints().inside, [0, 0.235, 0]);
    mesh.scale.set(size, size * 1.18, size);
    mesh.rotation.y = turn;
  }
  return g;
}

/* ---------- grass ---------- */

export type Patch = [x0: number, x1: number, z0: number, z1: number];
const [WIDE, DEEP] = [WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0];

/** Blades of grass round you, everywhere but on the `bare` patches. */
export function lawn(to: T.Object3D, bare: Patch[], color: string, few: boolean) {
  // How high it grows, seen from above
  const scale = 14; // pixels in a metre
  const map = drawn(Math.round(WIDE * scale), Math.round(DEEP * scale), (g) => {
    const random = seeded(3);
    g.fillStyle = "#c8c8c8";
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    for (let i = 0; i < 260; i++) {
      const [x, y, r] = [random() * g.canvas.width, random() * g.canvas.height, 12 + random() * 40];
      const soft = g.createRadialGradient(x, y, 0, x, y, r);
      const tone = random() > 0.5 ? "255,255,255" : "90,90,90";
      soft.addColorStop(0, `rgba(${tone},0.3)`);
      soft.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = soft;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.fillStyle = "#000000";
    for (const [x0, x1, z0, z1] of bare) g.fillRect((x0 - WORLD.x0) * scale - 1, (z0 - WORLD.z0) * scale - 1, (x1 - x0) * scale + 2, (z1 - z0) * scale + 2);
  });
  map.colorSpace = T.NoColorSpace;
  map.flipY = false;

  const reach = few ? 7 : 10;
  const count = few ? 3000 : 6400;
  const random = seeded(8);
  const [spots, tips]: number[][] = [[], []];
  for (let blade = 0; blade < 6; blade++) {
    const a = blade * 1.05 + random();
    const [x, z] = [Math.cos(a * 2.3) * 0.045, Math.sin(a * 2.3) * 0.045];
    const [lean, high, half] = [0.035 + random() * 0.05, 0.75 + random() * 0.5, 0.008];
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
  const you = { value: new T.Vector2() };
  const material = new T.MeshStandardMaterial({ color, roughness: 0.85, side: T.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { you, wind, high: { value: map } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float tip;\nattribute vec3 offset;\nuniform vec2 you;\nuniform float wind;\nuniform sampler2D high;\nvarying vec3 vBlade;")
      .replace("#include <begin_vertex>", `
        // A carpet that is always under you: tufts that fall behind come back in front. None on paths and the road.
        vec2 at = (offset.xy + floor(you / ${(reach * 2).toFixed(1)} - offset.xy + 0.5)) * ${(reach * 2).toFixed(1)};
        float grows = texture2D(high, (at - vec2(${WORLD.x0.toFixed(1)}, ${WORLD.z0.toFixed(1)})) / vec2(${WIDE.toFixed(2)}, ${DEEP.toFixed(2)})).r;
        grows *= 1.0 - smoothstep(${(reach * 0.6).toFixed(1)}, ${reach.toFixed(1)}, distance(at, you));
        float a = offset.z * 6.28;
        vec3 transformed = vec3(position.x * cos(a) - position.z * sin(a), position.y * grows * (0.09 + 0.08 * fract(offset.z * 7.0)), position.x * sin(a) + position.z * cos(a));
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
  return {
    material,
    mesh,
    /** Moves the carpet. */
    follow({ x, z }: { x: number; z: number }) {
      you.value.set(x, z);
    },
    dispose: () => map.dispose(),
  };
}
