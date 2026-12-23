// What things are made of. Colours come from the vertices; grain, weave, bricks and shine from two stacks of textures
// (art/surfaces.py) that one material samples, so a room full of wood, cloth and metal is still one draw call.
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HALL, HOUSE, INNER, WORLD } from "./plan";

const SIDE = 512; // pixels of a layer
const LAYERS = ["paint", "plaster", "wood", "fabric", "knit", "carpet", "leather", "metal", "terrazzo", "brick", "slate", "stone", "asphalt", "grass", "bark"] as const;

type Kind = {
  layer: (typeof LAYERS)[number];
  /** How many metres one tile covers. */
  size: number;
  /** Times the roughness in the texture, up to 2. */
  rough?: number;
  /** How deep the relief is, up to 2. */
  bump?: number;
  metal?: number;
  /** Runs on from one part to the next, like bricks round a window. Other kinds follow the long side of their part. */
  flow?: boolean;
};

const KINDS = {
  paint: { layer: "paint", size: 0.6, rough: 0.95, bump: 0.5 },
  gloss: { layer: "paint", size: 0.6, rough: 0.45, bump: 0.25 },
  paper: { layer: "paint", size: 0.5, rough: 1.8, bump: 0.5 },
  wall: { layer: "plaster", size: 2.4, flow: true, bump: 0.8 },
  wood: { layer: "wood", size: 0.85 },
  floor: { layer: "wood", size: 1.15, rough: 0.82, bump: 0.7 },
  fabric: { layer: "fabric", size: 0.42 },
  knit: { layer: "knit", size: 0.36, bump: 1.4 },
  carpet: { layer: "carpet", size: 0.7 },
  leather: { layer: "leather", size: 0.5 },
  metal: { layer: "metal", size: 0.5, metal: 1 },
  dull: { layer: "metal", size: 0.5, rough: 1.5, metal: 0.55 }, // powder-coated steel
  terrazzo: { layer: "terrazzo", size: 0.7, flow: true, bump: 0.4 },
  brick: { layer: "brick", size: 1.8, flow: true },
  slate: { layer: "slate", size: 2, flow: true },
  stone: { layer: "stone", size: 0.8, flow: true },
  soil: { layer: "stone", size: 0.5, rough: 1.1, bump: 2 },
  asphalt: { layer: "asphalt", size: 2.6, flow: true },
  grass: { layer: "grass", size: 1.5, flow: true },
  bark: { layer: "bark", size: 1.1, bump: 1.5 },
  glass: { layer: "paint", size: 1, rough: 0.1, bump: 0 },
} satisfies Record<string, Kind>;

const all: Record<string, Kind> = KINDS;

/** "wood #8a5433" is a colour with a kind; a colour alone is painted, unless it is one that always means something. */
const MEANS: Record<string, string> = { "#8a5433": "wood", "#b0703f": "wood", "#4d2c22": "wood" };
export function read(paint: string): [kind: Kind, color: string] {
  const [, name, color] = /^(\w+) (.+)$/.exec(paint) ?? [];
  return all[name] ? [all[name], color] : [all[MEANS[paint] ?? "paint"], paint];
}

/* ---------- what has to be loaded ---------- */

type Scenery = {
  /** Two stacks of textures, a layer for each of LAYERS. */
  color: T.DataArrayTexture;
  shape: T.DataArrayTexture;
  /** Sprays of leaves and flowers, for foliage.ts. */
  leaves: T.Texture;
  /** How thick and how bright the clouds are, all round. */
  clouds: T.Texture;
  /** The leaves of a pot plant, from the rim of its pot. */
  plant: T.BufferGeometry;
};
let loading: Promise<void> | undefined;
export let scenery: Scenery;

async function picture(name: string) {
  const reply = await fetch(`/textures/${name}.webp`);
  if (!reply.ok) throw new Error(`${name}.webp: ${reply.status}`);
  return createImageBitmap(await reply.blob(), { premultiplyAlpha: "none" });
}

function sampled<X extends T.Texture>(texture: X, anisotropy: number) {
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

async function layers(name: string) {
  const image = await picture(`surface-${name}`);
  const canvas = document.createElement("canvas");
  canvas.width = SIDE;
  canvas.height = image.height;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(image, 0, 0);
  image.close();
  return sampled(new T.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, SIDE, canvas.height).data.buffer), SIDE, SIDE, canvas.height / SIDE), 8);
}

async function flat(name: string, colorSpace: string) {
  const texture = sampled(new T.Texture(await picture(name)), 4);
  texture.flipY = false;
  texture.colorSpace = colorSpace;
  return texture;
}

async function load() {
  const [color, shape, leaves, clouds, plant] = await Promise.all([
    layers("color"), layers("shape"), flat("leaves", T.SRGBColorSpace), flat("clouds", T.NoColorSpace),
    new GLTFLoader().loadAsync("/models/plant.glb"),
  ]);
  scenery = { color, shape, leaves, clouds, plant: (plant.scene.getObjectByProperty("isMesh", true) as T.Mesh).geometry };
}

/** Loads the textures and leaves of the world, once. Await it before building anything. */
export function loadSurfaces() {
  loading ??= load().catch((error) => {
    loading = undefined; // so the next try loads again
    throw error;
  });
  return loading;
}

/** Frees the graphics memory. The pictures stay, for the next visit. */
export const disposeSurfaces = () => Object.values(scenery).forEach((part) => part.dispose());

/* ---------- the material ---------- */

/** Where little light gets: `contact` comes from light.ts, `feet` are where people stand. */
export const shades = {
  contact: { value: null as T.Texture | null },
  feet: { value: Array.from({ length: 8 }, () => new T.Vector2(999, 999)) },
};
const [WIDE, DEEP] = [WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0];
const f = (value: number) => value.toFixed(3);

const DARKNESS = `
  vec3 facing = inverseTransformDirection(normal, viewMatrix);
  float open = 1.0;
  if (vWorld.x > ${f(HOUSE.x0 - 0.1)} && vWorld.x < ${f(HOUSE.x1 + 0.1)} && abs(vWorld.z) < ${f(HOUSE.z1 + 0.1)}) {
    // The corners of the rooms
    vec2 sides = vWorld.x < ${f(HALL.x0 + INNER / 2)} ? vec2(${f(HOUSE.x0)}, ${f(HALL.x0)}) : vWorld.x < ${f(HALL.x1 - INNER / 2)} ? vec2(${f(HALL.x0 + INNER)}, ${f(HALL.x1 - INNER)}) : vec2(${f(HALL.x1)}, ${f(HOUSE.x1)});
    vec4 gap = max(vec4(vWorld.x - sides.x, sides.y - vWorld.x, vWorld.z - ${f(HOUSE.z0)}, ${f(HOUSE.z1)} - vWorld.z), 0.0);
    vec4 near = 0.34 * exp(-gap * 2.2) * (1.0 - abs(facing.xxzz));
    open *= (1.0 - near.x) * (1.0 - near.y) * (1.0 - near.z) * (1.0 - near.w);
  }
  open *= 1.0 - 0.3 * exp(-max(0.0, vWorld.y) * 3.0) * (1.0 - abs(facing.y));
  vec2 spot = (vWorld.xz + facing.xz * 0.05 - vec2(${f(WORLD.x0)}, ${f(WORLD.z0)})) / vec2(${f(WIDE)}, ${f(DEEP)});
  vec2 under = texture2D(contact, spot).rg * step(max(abs(spot.x - 0.5), abs(spot.y - 0.5)), 0.5);
  float low = exp(-max(0.0, vWorld.y) * 4.0);
  open *= (1.0 - 0.75 * under.r * low) * (1.0 - 0.62 * under.g * low);
  if (vWorld.y < 0.5 && facing.y > 0.3) for (int i = 0; i < 8; i++) {
    vec2 away = vWorld.xz - feet[i];
    float far = dot(away, away);
    open *= 1.0 - (0.42 * exp(-far * 34.0) + 0.24 * exp(-far * 6.0)) * low * max(0.0, facing.y);
  }
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.indirectSpecular *= open;
  reflectedLight.directDiffuse *= 0.45 + 0.55 * open;
  reflectedLight.directSpecular *= open;`;

/** Reads the attributes that `dressed` writes. */
export function surfaced(extra: T.MeshStandardMaterialParameters = {}) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...extra });
  material.userData.surfaced = true;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { surfaceColor: { value: scenery.color }, surfaceShape: { value: scenery.shape }, ...shades });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 surface;\nattribute vec3 finish;\nvarying vec3 vSurface;\nvarying vec3 vFinish;\nvarying vec3 vWorld;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurface = surface;\nvFinish = finish * vec3(2.0, 2.0, 1.0);\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray surfaceColor;\nuniform sampler2DArray surfaceShape;\nuniform sampler2D contact;\nuniform vec2 feet[8];\nvarying vec3 vSurface;\nvarying vec3 vFinish;\nvarying vec3 vWorld;")
      .replace("#include <aomap_fragment>", DARKNESS)
      .replace("#include <map_fragment>", `
        vec3 grain = texture(surfaceColor, vSurface).rgb;
        vec3 shape = texture(surfaceShape, vSurface).rgb;
        diffuseColor.rgb *= grain * grain * 4.0;
        if (vSurface.z == ${f(LAYERS.indexOf("grass"))}) { // patches, so that the lawn doesn't look tiled
          vec2 at = vWorld.xz;
          float patchy = sin(at.x * 0.9 + 1.7 * sin(at.y * 0.37)) + sin(at.y * 0.8 + 1.9 * sin(at.x * 0.41)) + 0.6 * sin(at.x * 2.3 + at.y * 1.7);
          diffuseColor.rgb *= mix(vec3(0.8, 0.88, 0.78), vec3(1.2, 1.1, 1.12), smoothstep(-1.6, 1.6, patchy));
        }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(roughness * shape.b * vFinish.x, 0.03, 1.0);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metalness * vFinish.z;")
      .replace("#include <normal_fragment_maps>", `
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
        vec2 st0 = dFdx(vSurface.xy), st1 = dFdy(vSurface.xy);
        vec3 q0perp = cross(normal, q0), q1perp = cross(q1, normal);
        vec3 along = q1perp * st0.x + q0perp * st1.x, down = q1perp * st0.y + q0perp * st1.y;
        float most = max(dot(along, along), dot(down, down));
        vec2 slope = (shape.rg * 2.0 - 1.0) * vFinish.y * (most > 0.0 ? inversesqrt(most) : 0.0);
        normal = normalize(normal + along * slope.x + down * slope.y);`);
  };
  return material;
}

/* ---------- laying the surface over a part ---------- */

const position = new T.Vector3();
const normal = new T.Vector3();
let parts = 0;

/**
 * Turns a part into loose triangles that lie where `matrix` puts them, with a colour and a surface.
 * Boxes and lumps get their texture from the side they face, rods round their middle.
 */
export function dressed(geometry: T.BufferGeometry, matrix: T.Matrix4, paint: string) {
  const [kind, color] = read(paint);
  const { type } = geometry;
  const size = (geometry as T.BufferGeometry & { parameters?: Partial<Record<string, number>> }).parameters ?? {};
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const scale = new T.Vector3().setFromMatrixScale(matrix);
  const long = max.clone().sub(min).multiply(scale).toArray();
  const local = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const part = local.clone().applyMatrix4(matrix);
  const own = part.attributes.uv;
  part.deleteAttribute("uv");
  const count = part.attributes.position.count;
  const surface = new Float32Array(count * 3);
  const layer = LAYERS.indexOf(kind.layer);
  // Every board is cut from another piece of the tree
  const [shiftU, shiftV] = kind.flow ? [0, 0] : [(parts * 0.618) % 1, (parts * 0.381) % 1];
  parts++;
  const from = kind.flow ? part : local;
  const round = type === "CylinderGeometry" && !kind.flow ? { u: Math.PI * (size.radiusTop! + size.radiusBottom!) * scale.x, v: long[1] } : type === "TorusGeometry" ? { u: Math.PI * 2 * size.radius!, v: Math.PI * 2 * size.tube! } : undefined;
  const metres = geometry.userData.metres as boolean | undefined; // its uv already is what we want
  for (let i = 0; i < count; i += 3) {
    normal.set(0, 0, 0);
    for (let k = i; k < i + 3; k++) normal.add(position.fromBufferAttribute(from.attributes.normal, k));
    const facing = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)];
    const axis = facing.indexOf(Math.max(...facing));
    const wrap = round && !(type === "CylinderGeometry" && axis === 1 && facing[1] > 2.9);
    // u and v for each side; v follows the grain
    let [a, b] = axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1];
    if (!kind.flow && long[a] > long[b]) [a, b] = [b, a];
    for (let k = i; k < i + 3; k++) {
      let u: number, v: number;
      if (metres) [u, v] = [own.getX(k), own.getY(k)];
      else if (wrap) [u, v] = [own.getX(k) * round.u, own.getY(k) * round.v];
      else {
        position.fromBufferAttribute(from.attributes.position, k);
        if (!kind.flow) position.multiply(scale);
        [u, v] = [position.getComponent(a), position.getComponent(b)];
        if (kind.flow && b === 1) v = -v; // rows of the picture run down
      }
      surface.set([u / kind.size + shiftU, v / kind.size + shiftV, layer], k * 3);
    }
  }
  part.setAttribute("surface", new T.BufferAttribute(surface, 3));
  const { r, g, b } = new T.Color(color);
  const finish = [(kind.rough ?? 1) / 2, (kind.bump ?? 1) / 2, kind.metal ?? 0].map((v) => Math.round(v * 255));
  const colors = new Float32Array(count * 3);
  const finishes = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    colors.set([r, g, b], i * 3);
    finishes.set(finish, i * 4);
  }
  part.setAttribute("color", new T.BufferAttribute(colors, 3));
  part.setAttribute("finish", new T.BufferAttribute(finishes, 4, true));
  for (const name of Object.keys(part.attributes)) if (!["position", "normal", "color", "surface", "finish"].includes(name)) part.deleteAttribute(name);
  return part;
}
