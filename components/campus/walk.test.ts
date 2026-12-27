import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error Node needs the .ts extension, which tsconfig doesn't allow in imports
import { BACK, TEACHER, areaAt, edges, examSpot, GATE, SEATS, START, wallSolids } from "./plan.ts";
// @ts-expect-error same
import { outside, route, walk } from "./walk.ts";

const table = { x0: -1, x1: 1, z0: -0.5, z1: 0.5 };
const room = [...outside(10, 8), table];
const inside = ({ x, z }: { x: number; z: number }) =>
  Math.hypot(x - Math.min(1, Math.max(-1, x)), z - Math.min(0.5, Math.max(-0.5, z))) < 0.239;

test("you can't walk through a table or a wall, from any side", () => {
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    let at = { x: Math.cos(a) * 3, z: Math.sin(a) * 3 };
    for (let step = 0; step < 200; step++) {
      at = walk(at, -Math.cos(a) * 0.2, -Math.sin(a) * 0.2, room);
      assert.ok(!inside(at), `inside the table from ${i}`);
      assert.ok(Math.abs(at.x) <= 4.761 && Math.abs(at.z) <= 3.761, `outside the room from ${i}`);
    }
  }
});

test("walking into something at an angle slides along it", () => {
  let at = { x: -0.9, z: 0.9 };
  for (let step = 0; step < 40; step++) at = walk(at, 0.1, -0.05, room);
  assert.ok(at.x > 1, "got past the table");
});

test("a spot inside the table is moved out of it", () => {
  assert.ok(!inside(walk({ x: 0.1, z: 0.3 }, 0, 0, room)));
});

test("a route goes round the table without touching it", () => {
  const to = { x: 0, z: 2 };
  let at = { x: 0, z: -2 };
  const points = route(at, to, room)!;
  assert.deepEqual(points.at(-1), to);
  for (const point of points) {
    for (let i = 0; i <= 20; i++) {
      const k = i / 20;
      assert.ok(!inside({ x: at.x + (point.x - at.x) * k, z: at.z + (point.z - at.z) * k }), "touched the table");
    }
    at = point;
  }
});

test("a route to a closed-off place is refused", () => {
  const wall = { x0: -5, x1: 5, z0: 1, z1: 1.2 };
  assert.equal(route({ x: 0, z: -2 }, { x: 0, z: 3 }, [...outside(10, 8), wall]), undefined);
});

test("a route to somewhere past the walls gives up", () => {
  const start = performance.now();
  assert.equal(route({ x: 0, z: 0 }, { x: 40, z: 0 }, outside(10, 8)), undefined);
  // What a changed page of a friend could say: this used up all the memory
  for (const x of [-900, -5000, -90_000, 1e13]) assert.equal(route({ x: 0, z: 0 }, { x, z: 5 }, outside(10, 8)), undefined, String(x));
  assert.ok(performance.now() - start < 2000);
});

test("the doors of the building let you get from the gate to every seat", () => {
  const walls = [...edges(), ...wallSolids()];
  for (const place of [START, TEACHER.lounge, TEACHER.class, ...SEATS.lounge, ...SEATS.class, ...SEATS.yard]) {
    assert.ok(route(GATE, place, walls), `no way to ${areaAt(place.x, place.z)} ${place.x}, ${place.z}`);
  }
});

test("24 people have a place each in class, and in front of the exam", () => {
  const apart = (all: { x: number; z: number }[]) => Math.min(...all.flatMap((a, i) => all.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z))));
  const seats = [...SEATS.class, ...BACK];
  assert.ok(seats.length >= 24 && apart(seats) > 0.7);
  for (let n = 2; n <= 24; n++) {
    const all = Array.from({ length: n }, (_, i) => examSpot(i, n));
    assert.ok(apart(all) > 0.39, String(n));
    for (const { x, z } of [...all, ...seats]) assert.ok(areaAt(x, z) === "class");
    for (const { z } of all) assert.ok(z < -2.1, "before the desks");
  }
});
