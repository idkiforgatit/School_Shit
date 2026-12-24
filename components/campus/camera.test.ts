import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
// @ts-expect-error Node needs explicit TypeScript file extensions.
import { createCameraBoom, NEAR, volume } from "./camera.ts";
// @ts-expect-error Node needs explicit TypeScript file extensions.
import { HOUSE, HALL, TALL, OUTER, wallSolids } from "./plan.ts";
// @ts-expect-error Node needs explicit TypeScript file extensions.
import { walk } from "./walk.ts";

const walls = wallSolids();
const barriers = walls.map((s) => volume(s, 0, TALL));
const constrain = createCameraBoom(barriers);

test("the camera and walker stay on their own side of every wall, including at grazing angles", () => {
  for (const wall of walls) {
    const axis = wall.x1 - wall.x0 < wall.z1 - wall.z0 ? "x" : "z";
    for (const sign of [-1, 1]) {
      const edge = axis === "x" ? (sign < 0 ? wall.x0 : wall.x1) : (sign < 0 ? wall.z0 : wall.z1);
      const at = new Vector3((wall.x0 + wall.x1) / 2, 1.25, (wall.z0 + wall.z1) / 2);
      at[axis] = edge + sign * 0.24;
      for (const drift of [-5, -1, 0, 1, 5]) {
        const camera = at.clone();
        camera[axis] -= sign * 4;
        camera[axis === "x" ? "z" : "x"] += drift;
        constrain(camera, at, 0.016, true);
        assert.ok((camera[axis] - edge) * sign > NEAR * 2);
      }
      const step = -sign * 0.195;
      const next = walk(at, axis === "x" ? step : 0, axis === "z" ? step : 0, walls);
      assert.ok((next[axis] - edge) * sign >= 0.239);
    }
  }
});

test("a camera orbit near a corner stays below the ceiling and inside both walls", () => {
  const ceiling = volume(HOUSE, TALL, TALL + 0.15);
  const move = createCameraBoom([...barriers, ceiling]);
  const player = new Vector3(HOUSE.x0 + 0.24, 1.25, HOUSE.z0 + 0.24);
  for (let i = 0; i < 360; i++) {
    const a = i * Math.PI / 180;
    const camera = player.clone().add(new Vector3(Math.cos(a) * 6, 5, Math.sin(a) * 6));
    move(camera, player, 0.05, true);
    assert.ok(camera.y < TALL - NEAR && camera.x > HOUSE.x0 + NEAR && camera.z > HOUSE.z0 + NEAR);
  }
});

test("open doorways remain clear and the camera eases back out after a collision", () => {
  const player = new Vector3(HALL.x, 1.25, HOUSE.z1 - 1);
  const outside = new Vector3(HALL.x, 1.8, HOUSE.z1 + OUTER + 4);
  const camera = outside.clone();
  const move = createCameraBoom(barriers);
  move(camera, player, 0.016, false);
  assert.deepEqual(camera, outside);
  camera.x += 12;
  const close = move(camera, player, 0.016, false);
  assert.ok(camera.x < HALL.x1);
  const returning = move(camera.copy(outside), player, 0.016, false);
  assert.ok(returning > close && returning < outside.distanceTo(player));
  move(camera.copy(outside), player, 0.016, true);
  assert.deepEqual(camera, outside);
});
