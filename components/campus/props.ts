// Real things: sets of scanned and modelled props, one for each part of the world, made by art/props.py.
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { breathe, type Vec3 } from "./kit";
import { finishOf, flat, surfaced } from "./surface";
import { file } from "./file";

const ZONES = ["lounge", "school", "building", "yard", "town", "pokes"]; // from the start. under.ts loads its own

/** The shape of a prop: what has its picture in the atlas, and what is painted like the rest of the world. */
type Piece = { atlas?: T.BufferGeometry; paint?: T.BufferGeometry };
type Set = { pieces: Map<string, Piece>; color: T.Texture; shape: T.Texture; cut: boolean };
const sets: Record<string, Set> = {};

/** Undoes the packing of the file: metres, light instead of sRGB, and the same attributes that `dressed` writes. */
function unpack({ geometry, matrixWorld }: T.Mesh, { kinds, reach }: { kinds: string[]; reach: number }) {
  const { position, normal, uv, _open, _metal, _kind, color } = geometry.attributes;
  const count = position.count;
  const [spots, facing, surface, colors] = Array.from({ length: 4 }, () => new Float32Array(count * 3));
  const finish = new Uint8Array(count * 4);
  const finishes = kinds.map(finishOf);
  const v = new T.Vector3();
  const tint = new T.Color("#ffffff");
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(matrixWorld).toArray(spots, i * 3);
    v.fromBufferAttribute(normal, i).normalize().toArray(facing, i * 3);
    const kind = _kind && finishes[_kind.getX(i)];
    if (kind) {
      tint.setRGB(color.getX(i), color.getY(i), color.getZ(i), T.SRGBColorSpace);
      surface.set([(uv.getX(i) * reach) / kind.size, (uv.getY(i) * reach) / kind.size, kind.layer], i * 3);
      finish.set(kind.finish, i * 4);
    } else {
      surface.set([uv.getX(i), uv.getY(i), 0], i * 3);
      finish.set([128, 128, Math.round(_metal.getX(i) * 255), 0], i * 4);
    }
    colors.set([tint.r, tint.g, tint.b].map((c) => c * _open.getX(i)), i * 3);
  }
  const out = new T.BufferGeometry();
  for (const [name, list] of [["position", spots], ["normal", facing], ["color", colors], ["surface", surface]] as const) out.setAttribute(name, new T.BufferAttribute(list, 3));
  out.setAttribute("finish", new T.BufferAttribute(finish, 4, true));
  out.setIndex(Array.from(geometry.index!.array));
  return out;
}

async function load(zone: string, small: boolean) {
  const end = small ? "-small" : "";
  const [{ scene }, color, shape] = await Promise.all([
    new GLTFLoader().loadAsync(file(`/models/${zone}.glb`)), flat(`${zone}-color${end}`, T.SRGBColorSpace), flat(`${zone}-shape${end}`, T.NoColorSpace),
  ]);
  const pieces = new Map<string, Piece>();
  scene.updateMatrixWorld(true);
  for (const node of scene.children) {
    await breathe();
    const piece: Piece = {};
    node.traverse((part) => {
      if (part instanceof T.Mesh) piece[part.material.name as keyof Piece] = unpack(part, node.userData as { kinds: string[]; reach: number });
    });
    pieces.set(node.name, piece);
  }
  sets[zone] = { pieces, color, shape, cut: scene.userData.cut };
}

/** Loads sets. Throws when one doesn't come: nothing can be built without them. The next try only loads what is still missing. */
export async function loadProps(zones: string[], small = matchMedia("(pointer: coarse)").matches) {
  await Promise.all(zones.map((zone) => sets[zone] || load(zone, small).catch((error) => console.error(`The props of "${zone}" are missing. No connection? Or make them with: python art/props.py ${zone}`, error))));
  if (zones.some((zone) => !sets[zone])) throw new Error("no connection");
}

export const loadAllProps = (small: boolean) => loadProps(ZONES, small);

/** Frees the graphics memory. The pictures stay, for the next visit. */
export function disposeProps() {
  for (const { color, shape } of Object.values(sets)) for (const picture of [color, shape]) picture.dispose();
}

const paints = new WeakMap<object, Record<string, T.Material>>();
/** The material of a set, in the same light as `like`: building.ts changes that with the time of day. */
export function propPaint(zone: string, like?: T.Material) {
  const set = sets[zone];
  const made = paints.get(like ?? set) ?? {};
  paints.set(like ?? set, made);
  if (made[zone]) return made[zone];
  const paint = surfaced(set.cut ? { alphaTest: 0.42, alphaToCoverage: true } : {}, set);
  paint.userData.like = like;
  if (like instanceof T.MeshStandardMaterial)
    for (const key of ["envMap", "envMapIntensity"] as const) Object.defineProperty(paint, key, { get: () => like[key], set() {} });
  return (made[zone] = paint);
}

/** What is in a set. */
export const propNames = (zone: string) => [...(sets[zone]?.pieces.keys() ?? [])];

function find(name: string): Piece {
  const [zone, piece] = name.split("/");
  const set = sets[zone];
  if (set && !set.pieces.has(piece)) console.error(`There is no prop "${name}". The set has: ${propNames(zone).join(", ")}`);
  return set?.pieces.get(piece) ?? {};
}

/**
 * Adds a prop like "lounge/sofa" with the middle of its foot at a point. It faces +z before `turn`; `tint` goes over its colours when it is merged.
 * `merge` joins it with the others below the same root. Without that it is lit by the place you are in.
 */
export function prop(to: T.Object3D, name: string, [x, y, z]: Vec3, turn = 0, scale: number | Vec3 = 1, tint = "#ffffff") {
  const { atlas, paint } = find(name);
  const zone = name.split("/")[0];
  const part = (geometry = new T.BufferGeometry(), set?: string) => {
    const mesh = new T.Mesh(geometry);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.prop = { set, tint };
    if (set) mesh.material = propPaint(set) as T.MeshBasicMaterial;
    else if (paint) mesh.material = (plain ??= surfaced()) as unknown as T.MeshBasicMaterial;
    return mesh;
  };
  const mesh = part(atlas ?? paint, atlas && zone);
  if (atlas && paint) mesh.add(part(paint));
  mesh.position.set(x, y, z);
  mesh.rotation.y = turn;
  if (typeof scale === "number") mesh.scale.setScalar(scale);
  else mesh.scale.set(...scale);
  to.add(mesh);
  return mesh;
}
let plain: T.Material | undefined; // for painted props that nobody merges

/**
 * Many of one prop in one draw call, for what stands about outside in numbers: `merge` is better below about 20,000 triangles
 * in all. `like` is the material whose light it is in. No contact shadow; not joined by `merge`.
 */
export function scatter(to: T.Object3D, name: string, like: T.Material, spots: { at: Vec3; turn?: number; scale?: number; tint?: string }[]) {
  const { atlas, paint } = find(name);
  const place = new T.Object3D();
  return ([[atlas, atlas && propPaint(name.split("/")[0], like)], [paint, like]] as const).flatMap(([geometry, material]) => {
    if (!geometry || !material) return [];
    const many = new T.InstancedMesh(geometry, material, spots.length);
    for (const [i, { at, turn = 0, scale = 1, tint = "#ffffff" }] of spots.entries()) {
      place.position.set(...at);
      place.rotation.y = turn;
      place.scale.setScalar(scale);
      place.updateMatrix();
      many.setMatrixAt(i, place.matrix);
      many.setColorAt(i, new T.Color(tint));
    }
    many.castShadow = many.receiveShadow = true;
    many.userData.ground = true; // light.ts would see all of them in one place
    to.add(many);
    return many;
  });
}

/** Lays a tint over the colours of a shape. */
export function dye(shape: T.BufferGeometry, tint: string) {
  const { r, g, b } = new T.Color(tint);
  const { color } = shape.attributes;
  for (let i = 0; i < color.count; i++) color.setXYZ(i, color.getX(i) * r, color.getY(i) * g, color.getZ(i) * b);
  return shape;
}

/** What `merge` joins: the props below a root as shapes where they stand, by set. Painted ones come under "". They are gone from the root afterwards. */
export function gatherProps(root: T.Object3D, toRoot: T.Matrix4) {
  const found: T.Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof T.Mesh && node.userData.prop) found.push(node);
  });
  const groups: Record<string, { shapes: T.BufferGeometry[]; shadow: boolean }> = {};
  for (const mesh of found) {
    const { set = "", tint } = mesh.userData.prop as { set?: string; tint: string };
    if (!mesh.geometry.attributes.position) continue;
    const shape = mesh.geometry.clone().applyMatrix4(toRoot.clone().multiply(mesh.matrixWorld));
    if (tint !== "#ffffff") dye(shape, tint);
    const group = (groups[set] ??= { shapes: [], shadow: false });
    group.shapes.push(shape);
    group.shadow ||= mesh.castShadow;
  }
  for (const mesh of found) mesh.removeFromParent();
  return groups;
}
