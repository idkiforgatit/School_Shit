// What never moves. All of it shares one long list of corners and stands in the world itself, so the graphics chip
// draws one piece after the other without changing anything in between, and nobody works out every frame where it is.
import * as T from "three";

/** Which part of the shared list a mesh has: `from` and `all`, of which `start` and `count` are drawn. `at` is where it stood. */
export type Piece = { from: number; all: number; start: number; count: number; at: T.Vector3 };
export const pieceOf = (node: T.Object3D) => node.userData.piece as Piece | undefined;

type Whole = T.Mesh<T.BufferGeometry, T.Material>;

/** Draws a piece right after another one of the same material with a single call: everything it needs is still set. */
export function drawTogether(renderer: T.WebGLRenderer) {
  const gl = renderer.getContext();
  const { render, renderBufferDirect } = renderer;
  let last: { camera: T.Camera; material: T.Material; side: T.Side; geometry: T.BufferGeometry; lit: boolean } | undefined;
  renderer.render = (scene, camera) => {
    last = undefined;
    render.call(renderer, scene, camera);
    last = undefined;
  };
  renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    const piece = pieceOf(object);
    if (piece) {
      if (last && last.camera === camera && last.material === material && last.side === material.side && last.geometry === geometry && last.lit === object.receiveShadow) return gl.drawElements(gl.TRIANGLES, piece.count, gl.UNSIGNED_INT, piece.start * 4);
      geometry.setDrawRange(piece.start, piece.count);
    }
    renderBufferDirect.call(renderer, camera, scene, geometry, material, object, group);
    last = piece && { camera, material, side: material.side, geometry, lit: object.receiveShadow };
  };
}

/** For a group that stands still: only what it holds may have moved. */
function onlyInside(this: T.Object3D, force?: boolean) {
  for (const child of this.children) child.updateMatrixWorld(force);
}

/** Joins what stands still in a finished `world`: all but what has `userData.moves` and what is below that. Do it before any of it is drawn. */
export function standStill(world: T.Object3D) {
  for (const steps = standingStill(world); !steps.next().done; );
}

/** The same in small steps, to do something else in between. Nothing of `world` may be seen before the last one. */
export function* standingStill(world: T.Object3D) {
  const kinds = new Map<string, Whole[]>(); // by the attributes they have
  const visit = (node: T.Object3D) => {
    if (node.userData.moves) return;
    for (const child of node.children) visit(child);
    if (node.type === "Mesh" && !(node as T.InstancedMesh).isInstancedMesh && !node.children.length) {
      const { geometry, material } = node as Whole;
      const { attributes } = geometry;
      if (!attributes.position?.count || Array.isArray(material) || Object.keys(geometry.morphAttributes).length) return;
      const kind = Object.keys(attributes).sort().map((name) => `${name} ${attributes[name].itemSize} ${attributes[name].array.constructor.name} ${attributes[name].normalized}`).join();
      kinds.set(kind, [...(kinds.get(kind) ?? []), node as Whole]);
    } else if (node.type === "Group" || node.type === "Scene") {
      node.updateMatrixWorld = onlyInside;
      // Groups whose parts were all joined into another mesh. They still know their parent, for where they are, and come back if they get something
      const empty = node.children.filter((child) => child.type === "Group" && !child.children.length && !child.name && !child.userData.moves);
      for (const child of empty)
        child.add = (...things) => {
          node.children.push(child);
          child.add = T.Object3D.prototype.add;
          return child.add(...things);
        };
      if (empty.length) node.children = node.children.filter((child) => !empty.includes(child));
    }
  };
  world.updateWorldMatrix(true, true);
  visit(world);
  yield;
  for (const all of kinds.values()) if (all.length > 1) yield* join(all);
}

const same = new T.Matrix4();
const nothing = () => {}; // out here: one made in `join` would keep all its lists in memory
type List = { name: string; list: Float32Array; itemSize: number; normalized: boolean; bits: Uint32Array; size: number };
/** Puts all of them into one list. Corners of a piece that are the same in everything are kept once: less memory, and the chip works out each only once. */
function* join(all: Whole[]) {
  const counts = all.map(({ geometry }) => geometry.attributes.position.count);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const shared = new T.BufferGeometry();
  const index = new Uint32Array(all.reduce((sum, { geometry }, i) => sum + (geometry.index?.count ?? counts[i]), 0));
  const lists = Object.entries(all[0].geometry.attributes as Record<string, T.BufferAttribute>).map(([name, { array, itemSize, normalized }]): List => {
    const list = new (array.constructor as Float32ArrayConstructor)(total * itemSize);
    return { name, list, itemSize, normalized, bits: new Uint32Array(list.buffer), size: (list.BYTES_PER_ELEMENT * itemSize) / 4 };
  });
  const list = (of: string) => lists.find(({ name }) => name === of)?.list;
  const places = (count: number) => 2 ** Math.ceil(Math.log2(count * 1.5));
  const seen = new Int32Array(places(Math.max(...counts)));
  const now = new Uint32Array(Math.max(...counts)); // which one stands for each
  let [kept, at] = [0, 0];
  for (const [n, mesh] of all.entries()) {
    const { geometry, matrixWorld } = mesh;
    const [from, count] = [kept, counts[n]];
    for (const { name, list, itemSize } of lists) list.set((geometry.attributes[name] as T.BufferAttribute).array, from * itemSize);
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const room = seen.subarray(0, places(count)).fill(-1);
    for (let i = 0; i < count; i += 4096) {
      kept = keep(lists, from, i, Math.min(count, i + 4096), kept, room, now);
      yield;
    }
    if (!matrixWorld.equals(same)) put(matrixWorld, list("position")!, list("normal"), from, kept);
    const long = geometry.index?.count ?? count;
    point(index, at, long, now, geometry.index?.array);
    if (matrixWorld.determinant() < 0) for (let i = at; i < at + long; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]]; // a mirror turns them inside out
    mesh.userData.piece = { from: at, all: long, start: at, count: long, at: new T.Vector3().setFromMatrixPosition(matrixWorld) } satisfies Piece;
    Object.assign(mesh, { geometry: shared, boundingSphere: geometry.boundingSphere!.clone().applyMatrix4(matrixWorld), matrixAutoUpdate: false, matrixWorldAutoUpdate: false, updateMatrixWorld: nothing });
    mesh.matrixWorld.identity();
    at += long;
    yield;
  }
  shared.setIndex(new T.BufferAttribute(index, 1));
  for (const { name, list, itemSize, normalized } of lists) {
    shared.setAttribute(name, new T.BufferAttribute(list.slice(0, kept * itemSize), itemSize, normalized));
    yield;
  }
}

// The long loops stand on their own: a browser makes a loop quick while it runs, but not one in a function that can wait

/** Moves the corners `i` to `end` after `from` up to the ones already `kept`, but for those that are there. `seen` finds them by a number made of the corner, or in the next free place. */
function keep(lists: List[], from: number, i: number, end: number, kept: number, seen: Int32Array, now: Uint32Array) {
  const mask = seen.length - 1;
  for (; i < end; i++) {
    let place = 0;
    for (let l = 0; l < lists.length; l++) {
      const { bits, size } = lists[l];
      for (let k = (from + i) * size, last = k + size; k < last; k++) place = Math.imul(place ^ bits[k], 0x9e3779b1) ^ (place >>> 15);
    }
    place = (place ^ (place >>> 16)) & mask;
    while (seen[place] >= 0 && !twins(lists, seen[place], from + i)) place = (place + 1) & mask;
    if (seen[place] < 0) {
      for (let l = 0; l < lists.length; l++) {
        const { bits, size } = lists[l];
        for (let k = 0; k < size; k++) bits[kept * size + k] = bits[(from + i) * size + k];
      }
      seen[place] = kept++;
    }
    now[i] = seen[place];
  }
  return kept;
}

/** Whether two corners are the same, bit by bit. */
function twins(lists: List[], a: number, b: number) {
  for (let l = 0; l < lists.length; l++) {
    const { bits, size } = lists[l];
    for (let k = 0; k < size; k++) if (bits[a * size + k] !== bits[b * size + k]) return false;
  }
  return true;
}

/** Puts corners where they stand in the world. By hand: three's own way takes five times as long, and there are a million of them. */
function put(matrix: T.Matrix4, position: Float32Array, normal: Float32Array | undefined, from: number, till: number) {
  const [e, t] = [matrix.elements, new T.Matrix3().getNormalMatrix(matrix).elements];
  for (let i = from * 3; i < till * 3; i += 3) {
    const [x, y, z] = [position[i], position[i + 1], position[i + 2]];
    position[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
    position[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    position[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
  if (!normal) return;
  for (let i = from * 3; i < till * 3; i += 3) {
    const [x, y, z] = [normal[i], normal[i + 1], normal[i + 2]];
    const [a, b, c] = [t[0] * x + t[3] * y + t[6] * z, t[1] * x + t[4] * y + t[7] * z, t[2] * x + t[5] * y + t[8] * z];
    const long = Math.sqrt(a * a + b * b + c * c) || 1;
    normal[i] = a / long;
    normal[i + 1] = b / long;
    normal[i + 2] = c / long;
  }
}

function point(index: Uint32Array, at: number, long: number, now: Uint32Array, own?: ArrayLike<number>) {
  for (let i = 0; i < long; i++) index[at + i] = now[own ? own[i] : i];
}
