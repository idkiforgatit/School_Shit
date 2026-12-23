import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error Node needs the .ts extension, which tsconfig doesn't allow in imports
import { type Ball, fly, helped, HOOP, perfect, RADIUS, thrown } from "./ball.ts";

/** Throws from a spot on the court and says how it ended. */
function shoot(x: number, z: number, wrong = 1) {
  const from = { x, y: 1.95, z };
  const best = perfect(from)!;
  const ball: Ball = thrown(from, Math.atan2(HOOP.x - x, HOOP.z - z), best * wrong);
  let scored = false;
  for (let i = 0; i < 60 * 8; i++) scored = fly(ball, 1 / 60, []).scored || scored;
  return { scored, ball };
}

test("the perfect throw goes in from all over the court", () => {
  for (const [x, z] of [[15.2, -20], [13, -19], [18, -21], [11, -18], [15.2, -16]]) assert.ok(shoot(x, z).scored, `${x}, ${z}`);
});

test("too soft misses", () => assert.equal(shoot(15.2, -19, 0.8).scored, false));

test("the ball comes to rest on the ground", () => {
  const { ball } = shoot(14, -19);
  assert.ok(Math.abs(ball.y - RADIUS) < 0.01, `y ${ball.y}`);
  assert.ok(Math.hypot(ball.vx, ball.vz) < 0.5);
});

test("it can't get into a block", () => {
  const wall = { x0: 2, x1: 3, y0: 0, y1: 4, z0: -5, z1: 5 };
  const ball: Ball = { x: 0, y: 1, z: 0, vx: 20, vy: 0, vz: 0 };
  for (let i = 0; i < 120; i++) {
    fly(ball, 1 / 30, [wall]);
    assert.ok(ball.x <= 2 - RADIUS + 0.01, `x ${ball.x}`);
  }
});

test("help only comes when you nearly had it", () => {
  const from = { x: 15.2, y: 1.95, z: -19 };
  const best = perfect(from)!;
  assert.deepEqual(helped(from, Math.PI, best + 0.2), { heading: Math.PI, speed: best, sure: true });
  assert.equal(helped(from, Math.PI, best + 1.5).sure, false);
  assert.equal(helped(from, 0, best).sure, false); // facing away
});
