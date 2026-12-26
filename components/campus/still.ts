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
function* join(all: Whole[]) {
  const [first] = all;
  const counts = all.map(({ geometry }) => geometry.attributes.position.count);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const shared = new T.BufferGeometry();
  const index = new Uint32Array(all.reduce((sum, { geometry }, i) => sum + (geometry.index?.count ?? counts[i]), 0));
  for (const [name, { array, itemSize, normalized }] of Object.entries(first.geometry.attributes as Record<string, T.BufferAttribute>))
    shared.setAttribute(name, new T.BufferAttribute(new (array.constructor as Float32ArrayConstructor)(total * itemSize), itemSize, normalized));
  let [corner, at] = [0, 0];
  const turned = new T.Matrix3();
  for (const [n, mesh] of all.entries()) {
    const { geometry, matrixWorld } = mesh;
    for (const [name, { array, itemSize }] of Object.entries(geometry.attributes as Record<string, T.BufferAttribute>)) (shared.attributes[name].array as Float32Array).set(array, corner * itemSize);
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    if (!matrixWorld.equals(same)) {
      const [position, normal] = [shared.attributes.position.array as Float32Array, shared.attributes.normal?.array as Float32Array | undefined];
      turned.getNormalMatrix(matrixWorld);
      const [e, t] = [matrixWorld.elements, turned.elements];
      // By hand: three's own way takes five times as long, and there are a million of them
      for (let i = corner * 3; i < (corner + counts[n]) * 3; i += 3) {
        let [x, y, z] = [position[i], position[i + 1], position[i + 2]];
        position[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
        position[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        position[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        if (!normal) continue;
        [x, y, z] = [normal[i], normal[i + 1], normal[i + 2]];
        const [a, b, c] = [t[0] * x + t[3] * y + t[6] * z, t[1] * x + t[4] * y + t[7] * z, t[2] * x + t[5] * y + t[8] * z];
        const long = Math.sqrt(a * a + b * b + c * c) || 1;
        normal[i] = a / long;
        normal[i + 1] = b / long;
        normal[i + 2] = c / long;
      }
    }
    const long = geometry.index?.count ?? counts[n];
    const own = geometry.index?.array;
    for (let i = 0; i < long; i++) index[at + i] = corner + (own ? own[i] : i);
    if (matrixWorld.determinant() < 0) for (let i = at; i < at + long; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]]; // a mirror turns them inside out
    mesh.userData.piece = { from: at, all: long, start: at, count: long, at: new T.Vector3().setFromMatrixPosition(matrixWorld) } satisfies Piece;
    Object.assign(mesh, { geometry: shared, boundingSphere: geometry.boundingSphere!.clone().applyMatrix4(matrixWorld), matrixAutoUpdate: false, matrixWorldAutoUpdate: false, updateMatrixWorld: () => {} });
    mesh.matrixWorld.identity();
    corner += counts[n];
    at += long;
    yield;
  }
  shared.setIndex(new T.BufferAttribute(index, 1));
  yield* shareCorners(shared);
}

/** Leaves one of all corners that are the same in everything: less memory, and the chip works out each only once. */
function* shareCorners(shape: T.BufferGeometry) {
  const { count } = shape.attributes.position;
  const all = Object.entries(shape.attributes as Record<string, T.BufferAttribute>);
  const lists = all.map(([, { array, itemSize }]) => ({ list: new Uint32Array(array.buffer), size: (array.BYTES_PER_ELEMENT * itemSize) / 4 })); // bit by bit
  const twins = (a: number, b: number) => {
    for (const { list, size } of lists) for (let k = 0; k < size; k++) if (list[a * size + k] !== list[b * size + k]) return false;
    return true;
  };
  const seen = new Int32Array(2 ** Math.ceil(Math.log2(count * 1.5))).fill(-1); // by a number made of the corner, or the next free place
  const now = new Uint32Array(count); // which one stands for each
  let kept = 0;
  for (let i = 0; i < count; i++) {
    if (i % 4096 === 0) yield;
    let place = 0;
    for (const { list, size } of lists) for (let k = i * size; k < (i + 1) * size; k++) place = Math.imul(place ^ list[k], 0x9e3779b1) ^ (place >>> 15);
    place = (place ^ (place >>> 16)) & (seen.length - 1);
    while (seen[place] >= 0 && !twins(seen[place], i)) place = (place + 1) & (seen.length - 1);
    if (seen[place] < 0) {
      for (const { list, size } of lists) for (let k = 0; k < size; k++) list[kept * size + k] = list[i * size + k];
      seen[place] = kept++;
    }
    now[i] = seen[place];
  }
  const { array } = shape.index!;
  for (let i = 0; i < array.length; i++) array[i] = now[array[i]];
  yield;
  for (const [name, { array, itemSize, normalized }] of all) shape.setAttribute(name, new T.BufferAttribute(array.slice(0, kept * itemSize), itemSize, normalized));
}
