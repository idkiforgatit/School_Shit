import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error Node needs the .ts extension, which tsconfig doesn't allow in imports
import { around, count, dig, drop, hide, isStuck, slide, type Tile, type Way } from "./games.ts";

const row = (...ns: number[]): Tile[] => ns.flatMap((n, x) => (n ? [{ id: x + 1, n, x, y: 0 }] : []));
const after = (tiles: Tile[], way: Way) => {
  const { tiles: now, points, moved } = slide(tiles, way);
  return { row: [0, 1, 2, 3].map((x) => now.find((t: Tile) => t.x === x && t.y === 0)?.n ?? 0), points, moved };
};

test("2048 pushes and joins", () => {
  assert.deepEqual(after(row(0, 2, 0, 2), [-1, 0]), { row: [4, 0, 0, 0], points: 4, moved: true });
  assert.deepEqual(after(row(2, 2, 2, 2), [1, 0]), { row: [0, 0, 4, 4], points: 8, moved: true });
  assert.deepEqual(after(row(2, 2, 2, 0), [1, 0]), { row: [0, 0, 2, 4], points: 4, moved: true });
  assert.deepEqual(after(row(4, 2, 2, 0), [-1, 0]), { row: [4, 4, 0, 0], points: 4, moved: true }); // the new 4 waits a turn
  assert.deepEqual(after(row(2, 4, 0, 0), [-1, 0]), { row: [2, 4, 0, 0], points: 0, moved: false });
});

test("2048 ends when nothing fits or joins", () => {
  const full = Array.from({ length: 16 }, (_, i) => ({ id: i + 1, n: (i + Math.floor(i / 4)) % 2 ? 2 : 4, x: i % 4, y: Math.floor(i / 4) }));
  assert.equal(isStuck(full), true);
  assert.equal(isStuck(full.map((t) => (t.id === 1 ? { ...t, n: 2 } : t))), false);
  assert.equal(drop(full, 0, 0).length, 16);
  assert.deepEqual(drop(row(2, 2, 2, 0), 0, 0.95).at(-1), { id: 4, n: 4, x: 3, y: 0 });
});

test("mines: the first dig is safe", () => {
  const field = { wide: 8, high: 10 };
  for (const luck of [0, 0.5, 0.999]) {
    const mines = hide(field, 16, 0, () => luck);
    assert.equal(new Set(mines).size, 16);
    assert.equal(mines.some((m: number) => m === undefined || m === 0 || around(0, field).includes(m)), false);
  }
});

test("mines: an empty square opens up to the numbers", () => {
  const field = { wide: 4, high: 1 };
  assert.equal(count(1, field, [2]), 1);
  assert.deepEqual(dig(0, field, [3], []).toSorted(), [0, 1, 2]);
  assert.deepEqual(dig(2, field, [3], []), [2]);
});
