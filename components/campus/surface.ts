// What things are made of. Colours come from the vertices; grain, weave, bricks and shine from two stacks of textures
// (art/surfaces.py) that one material samples, so a room full of wood, cloth and metal is still one draw call.
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HALL, HOUSE, INNER, WORLD } from "./plan";
import { disposeProps, loadAllProps } from "./props";
import { file } from "./file";

const SIDE = 512; // pixels of a layer in the files
const LAYERS = [
  "paint", "plaster", "wood", "fabric", "knit", "carpet", "leather", "metal", "terrazzo", "brick", "slate", "stone", "asphalt", "grass", "bark",
  "planks", "boards", "pantiles", "rubble", "concrete", "paving", "cobbles", "gravel", "soil", "ceramic", "lino", "wallpaper", "card", "rubber",
  "chipped", "ceiling", "corrugated", "gingham", "stains",
] as const;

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
  /** How uneven a large surface of it is, 0 to 1: lighter, darker and duller patches a few metres wide, so that tiles don't show. */
  patchy?: number;
};

const KINDS = {
  paint: { layer: "paint", size: 0.9, rough: 0.95, bump: 0.6 },
  gloss: { layer: "paint", size: 0.9, rough: 0.5, bump: 0.4 },
  paper: { layer: "paint", size: 0.5, rough: 1.8, bump: 0.5 },
  wall: { layer: "plaster", size: 2.4, flow: true, bump: 0.8, patchy: 0.35 },
  wood: { layer: "wood", size: 0.85 },
  floor: { layer: "wood", size: 1.15, rough: 0.66, bump: 0.6, patchy: 0.45 }, // varnished: it mirrors the windows a little
  fabric: { layer: "fabric", size: 0.42 },
  knit: { layer: "knit", size: 0.36, bump: 1.4 },
  carpet: { layer: "carpet", size: 0.6, patchy: 0.2 },
  leather: { layer: "leather", size: 0.4, bump: 0.7 },
  metal: { layer: "metal", size: 1, metal: 1 },
  dull: { layer: "metal", size: 1, rough: 1.5, metal: 0.55 }, // powder-coated steel
  terrazzo: { layer: "terrazzo", size: 0.7, flow: true, rough: 0.75, bump: 0.3, patchy: 0.25 },
  brick: { layer: "brick", size: 1.75, flow: true, patchy: 0.5 },
  slate: { layer: "slate", size: 2.6, flow: true, patchy: 0.6 },
  stone: { layer: "stone", size: 0.8, flow: true, patchy: 0.4 },
  soil: { layer: "soil", size: 1.1, flow: true, patchy: 0.4 },
  asphalt: { layer: "asphalt", size: 2.6, flow: true, patchy: 0.8 },
  grass: { layer: "grass", size: 1.5, flow: true, patchy: 0.75 },
  bark: { layer: "bark", size: 1.1, bump: 1.5 },
  glass: { layer: "paint", size: 1, rough: 0.1, bump: 0 },
  planks: { layer: "planks", size: 1, flow: true, patchy: 0.3 }, // upright, 14 cm wide; along z on a floor
  boards: { layer: "boards", size: 1.1, flow: true, patchy: 0.4 }, // weathered and lying; along x on a floor
  pantiles: { layer: "pantiles", size: 1.8, flow: true, patchy: 0.6 }, // clay roof tiles
  rubble: { layer: "rubble", size: 1.6, flow: true, patchy: 0.4 }, // a rough stone wall
  concrete: { layer: "concrete", size: 1.8, flow: true, patchy: 0.6 },
  paving: { layer: "paving", size: 1.8, flow: true, patchy: 0.7 }, // slabs of 45 cm
  cobbles: { layer: "cobbles", size: 1.2, flow: true, patchy: 0.5 },
  gravel: { layer: "gravel", size: 1.5, flow: true, patchy: 0.6 },
  ceramic: { layer: "ceramic", size: 0.6, flow: true, patchy: 0.15 }, // glazed wall tiles of 10 cm
  lino: { layer: "lino", size: 1, flow: true, patchy: 0.4 }, // printed with a pattern of 17 cm
  wallpaper: { layer: "wallpaper", size: 0.9, flow: true, patchy: 0.25 },
  card: { layer: "card", size: 1.2 },
  rubber: { layer: "rubber", size: 0.4 },
  chipped: { layer: "chipped", size: 1.4 }, // old gloss paint, gone in places
  ceiling: { layer: "ceiling", size: 1.8, flow: true, patchy: 0.25 }, // panels of 60 cm
  corrugated: { layer: "corrugated", size: 1, flow: true, patchy: 0.4 }, // a roller shutter
  gingham: { layer: "gingham", size: 0.5 },
} satisfies Record<string, Kind>;

const all: Record<string, Kind> = KINDS;

/** "wood #8a5433" is a colour with a kind; a colour alone is painted, unless it is one that always means something. */
const MEANS: Record<string, string> = { "#8a5433": "wood", "#b0703f": "wood", "#4d2c22": "wood" };
export function read(paint: string): [kind: string, color: string] {
  const [, name, color] = /^(\w+) (.+)$/.exec(paint) ?? [];
  return all[name] ? [name, color] : [MEANS[paint] ?? "paint", paint];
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
const phone = () => matchMedia("(pointer: coarse)").matches;

async function picture(name: string) {
  const reply = await fetch(file(`/textures/${name}.webp`));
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
  const side = image.width / 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  const pixels = new Uint8Array(side * side * 4 * LAYERS.length);
  for (let i = 0; i < LAYERS.length; i++) {
    g.drawImage(image, -(i % 2) * side, -Math.floor(i / 2) * side);
    pixels.set(g.getImageData(0, 0, side, side).data, side * side * 4 * i);
  }
  image.close();
  return sampled(new T.DataArrayTexture(pixels, side, side, LAYERS.length), 8);
}

export async function flat(name: string, colorSpace: string) {
  const texture = sampled(new T.Texture(await picture(name)), 4);
  texture.flipY = false;
  texture.colorSpace = colorSpace;
  return texture;
}

async function load() {
  const [color, shape, leaves, clouds, plant] = await Promise.all([
    layers("color"), layers(phone() ? "shape-small" : "shape"), flat("leaves", T.SRGBColorSpace), flat("clouds", T.NoColorSpace),
    new GLTFLoader().loadAsync(file("/models/plant.glb")),
    loadAllProps(phone()),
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
export function disposeSurfaces() {
  for (const part of Object.values(scenery)) part.dispose();
  disposeProps();
}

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
    open *= 1.0 - (0.5 * exp(-far * 34.0) + 0.34 * exp(-far * 6.0)) * low * max(0.0, facing.y);
  }
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.indirectSpecular *= open;
  reflectedLight.directDiffuse *= 0.45 + 0.55 * open;
  reflectedLight.directSpecular *= open;`;

const STACKS = `
  vec3 grain = texture(surfaceColor, vSurface).rgb;
  vec3 shape = texture(surfaceShape, vSurface).rgb;
  vec3 patchy = texture(surfaceColor, vec3((vWorld.xz + vWorld.y * vec2(0.6, 0.8)) * 0.08, ${f(LAYERS.indexOf("stains"))})).rgb;
  patchy = mix(vec3(1.0), patchy * patchy * 4.0, vFinish.w);
  shape.b *= mix(1.0, 1.5 - 0.5 * patchy.g, vFinish.w);
  diffuseColor.rgb *= grain * grain * 4.0 * patchy;`;
const ATLAS = `
  vec4 grain = texture2D(surfaceColor, vSurface.xy);
  vec3 shape = texture2D(surfaceShape, vSurface.xy).rgb;
  #ifdef USE_ALPHATEST
    vec2 texels = vSurface.xy * vec2(textureSize(surfaceColor, 0));
    grain.a *= 1.0 + 0.3 * max(0.0, 0.5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels))))); // or leaves thin out far away
  #endif
  diffuseColor *= grain;`;

/** Reads the attributes that `dressed` writes, from the two stacks or from the `atlas` of a set of props. */
export function surfaced(extra: T.MeshStandardMaterialParameters = {}, atlas?: { color: T.Texture; shape: T.Texture }) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...extra });
  material.userData.surfaced = true;
  const { color, shape } = atlas ?? scenery;
  const sampler = atlas ? "sampler2D" : "sampler2DArray";
  material.customProgramCacheKey = () => `surfaced ${sampler}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { surfaceColor: { value: color }, surfaceShape: { value: shape }, ...shades });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 surface;\nattribute vec4 finish;\nvarying vec3 vSurface;\nvarying vec4 vFinish;\nvarying vec3 vWorld;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vSurface = surface;
        vFinish = finish * vec4(2.0, 2.0, 1.0, 1.0);
        vec4 stands = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          stands = instanceMatrix * stands;
        #endif
        vWorld = (modelMatrix * stands).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nprecision highp sampler2DArray;\nuniform ${sampler} surfaceColor;\nuniform ${sampler} surfaceShape;\nuniform sampler2D contact;\nuniform vec2 feet[8];\nvarying vec3 vSurface;\nvarying vec4 vFinish;\nvarying vec3 vWorld;`)
      .replace("#include <aomap_fragment>", DARKNESS)
      .replace("#include <map_fragment>", atlas ? ATLAS : STACKS)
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

/** Which layer a kind of surface is, the size of its tile and what goes into the attribute `finish`. */
export function finishOf(name: string) {
  const kind = all[name];
  const { rough = 1, bump = 1, metal = 0, patchy = 0 } = kind;
  return { layer: LAYERS.indexOf(kind.layer), size: kind.size, finish: [rough / 2, bump / 2, metal, patchy].map((v) => Math.round(v * 255)) };
}

/**
 * Turns a part into loose triangles that lie where `matrix` puts them, with a colour and a surface.
 * Boxes and lumps get their texture from the side they face, rods round their middle.
 */
export function dressed(geometry: T.BufferGeometry, matrix: T.Matrix4, paint: string) {
  const [name, color] = read(paint);
  const kind = all[name];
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
  const { layer, finish } = finishOf(name);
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
