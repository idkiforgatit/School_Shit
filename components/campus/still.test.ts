import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
// @ts-expect-error Node needs the .ts extension, which tsconfig doesn't allow in imports
import { drawTogether, pieceOf, standingStill, standStill } from "./still.ts";

const paint = new T.MeshBasicMaterial();
/** All triangles of a world where they stand, with the side they face. */
function triangles(world: T.Object3D) {
  const found: string[] = [];
  world.updateMatrixWorld();
  world.traverse((node) => {
    if (!(node instanceof T.Mesh) || node instanceof T.InstancedMesh) return;
    const { index, attributes: { position } } = node.geometry as T.BufferGeometry;
    const { start, count } = pieceOf(node) ?? { start: 0, count: position.count };
    for (let i = start; i < start + count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new T.Vector3().fromBufferAttribute(position, index?.getX(i + k) ?? i + k).applyMatrix4(node.matrixWorld));
      const face = new T.Triangle(a, b, c).getNormal(new T.Vector3()).multiplyScalar(node.matrixWorld.determinant() < 0 ? -1 : 1);
      found.push([...[a, b, c].map((v) => v.toArray().map((x) => x.toFixed(3)).join()).sort(), ...face.toArray().map((x) => Math.round(x * 100) + 0)].join(" "));
    }
  });
  return found.sort();
}

function world() {
  const room = new T.Scene();
  const [shelf, cat, left] = [new T.Group(), new T.Group(), new T.Group()];
  shelf.position.set(3, 1, 0);
  shelf.rotation.y = 0.7;
  cat.userData.moves = true;
  room.add(shelf, cat, left);
  const box = () => new T.Mesh(new T.BoxGeometry(1, 2, 3).toNonIndexed(), paint);
  const [a, mirrored, moving, many] = [box(), box(), box(), new T.InstancedMesh(new T.BoxGeometry(), paint, 2)];
  mirrored.scale.x = -1;
  mirrored.position.x = 4;
  shelf.add(a, mirrored);
  cat.add(moving);
  room.add(many);
  return { room, a, mirrored, moving, many, left };
}

test("What stands still looks the same afterwards, and only that is joined", () => {
  const { room, a, mirrored, moving, many, left } = world();
  const before = triangles(room);
  standStill(room);
  assert.deepEqual(triangles(room), before);
  assert.equal(a.geometry, mirrored.geometry);
  assert.equal(a.geometry.attributes.position.count, 48);
  assert.ok(!pieceOf(moving) && !pieceOf(many));
  moving.parent!.position.x = 9;
  assert.notDeepEqual(triangles(room), before);
  // An empty group is skipped until something is put into it
  assert.ok(!room.children.includes(left));
  left.add(new T.Mesh(new T.BoxGeometry(), paint));
  assert.ok(room.children.includes(left));
});

test("Something big is joined in steps, and no corner of it is kept twice", () => {
  const room = new T.Scene();
  const big = new T.Mesh(new T.PlaneGeometry(1, 1, 40, 40).toNonIndexed(), paint); // 9600 corners, 41 x 41 different ones
  const small = new T.Mesh(new T.PlaneGeometry().toNonIndexed(), paint);
  small.position.x = 2;
  room.add(big, small);
  const before = triangles(room);
  let count = 0;
  for (const steps = standingStill(room); !steps.next().done; ) count++;
  assert.ok(count > 4);
  assert.deepEqual(triangles(room), before);
  assert.equal(big.geometry.attributes.position.count, 41 * 41 + 4);
});

test("Pieces of one material in a row are set up once, and each draws its own part", () => {
  const { room, a, mirrored, moving } = world();
  standStill(room);
  const calls: string[] = [];
  const other = new T.MeshBasicMaterial();
  const renderer = {
    getContext: () => ({ TRIANGLES: 4, UNSIGNED_INT: 5125, drawElements: (_: number, count: number, __: number, at: number) => calls.push(`quick ${at / 4} ${count}`) }),
    render: (_: T.Scene, camera: T.Camera) => {
      for (const [mesh, material] of [[a, paint], [mirrored, paint], [moving, paint], [a, paint], [mirrored, other]] as const) renderer.renderBufferDirect(camera, room, mesh.geometry, material, mesh, null as never);
    },
    renderBufferDirect: (...[, , { drawRange: { start, count } }]: Parameters<T.WebGLRenderer["renderBufferDirect"]>) => void calls.push(`full ${start} ${count}`),
  };
  drawTogether(renderer as unknown as T.WebGLRenderer);
  renderer.render(room, new T.Camera());
  assert.deepEqual(calls, ["full 0 36", "quick 36 36", "full 0 Infinity", "full 0 36", "full 36 36"]);
});
