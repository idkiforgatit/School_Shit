import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error Node needs the .ts extension, which tsconfig doesn't allow in imports
import { asks, ballAt, END, move, pack, points, score, squareAt, STROKE, TABLE, toss, unpack } from "./lounge-games.ts";

test("darts count like on a real board", () => {
  assert.equal(points(0, 0), 50);
  assert.equal(points(0, 6), 25);
  assert.equal(points(0, 47), 60);
  assert.equal(points(0, 76), 40);
  assert.equal(points(60, 0), 6);
  assert.equal(points(0, -60), 3);
  assert.equal(points(-60, 0), 11);
  assert.equal(points(-19, 57), 5); // left of the 20
  assert.equal(points(0, 90), 0);
  for (let seed = 0; seed < 300; seed++) assert.ok(Math.hypot(...(toss(seed, 0) as [number, number])) < 106, "it hits the board or the mat round it");
});

test("the ball crosses the net, touches the table once a stroke and is gone in the end", () => {
  const at = { x: 0, y: 0, z: 0 };
  for (let seed = 0; seed < 40; seed++)
    for (const serves of [0, 1]) {
      const strokes = 1 + (seed % 9);
      let before = serves ? 1 : -1;
      for (let s = 0; s < strokes * STROKE; s += 0.01) {
        assert.ok(ballAt(s, serves, strokes, seed, at));
        assert.ok(at.y > TABLE.y - 0.001 && Math.abs(at.z) < 0.75);
        if (before * at.x < 0) assert.ok(at.y > 0.95, `over the net: ${at.y}`);
        if (Math.abs(at.x) > 0.05) before = Math.sign(at.x);
      }
      assert.equal(ballAt(strokes * STROKE + 2, serves, strokes, seed, at), false);
    }
  assert.deepEqual(score([0, 0], 0, 1), [1, 0]);
  assert.deepEqual(score([1, 4], 0, 4), [1, 5]);
  assert.deepEqual(score([1, 5], 1, 1), [0, 1]);
});

test("the board game goes round the picture and fits into a message", () => {
  const seen = new Set(Array.from({ length: END + 1 }, (_, i) => String(squareAt(i))));
  assert.equal(seen.size, END + 1);
  for (let i = 1; i <= END; i++) assert.equal(Math.abs(squareAt(i)[0] - squareAt(i - 1)[0]) + Math.abs(squareAt(i)[1] - squareAt(i - 1)[1]), 1, `square ${i + 1} is next to the one before`);
  assert.deepEqual(squareAt(END), [2, 4]);
  assert.deepEqual([3, 8, 28].map(asks), [true, true, true]);
  const at = [30, 7, 0, 29];
  assert.deepEqual(unpack(pack(at)), at);
  assert.ok(Math.max(...pack([31, 31, 31, 31])) < 1e5);
  assert.deepEqual(move([1, 2, 3, 29], 3, 6), [1, 2, 3, 30]);
  assert.deepEqual(move([1, 2, 3, 30], 0, 4), [4, 0, 0, 0]);
  assert.deepEqual(move([1, 0, 0, 0], 0, -2), [0, 0, 0, 0]);
});
