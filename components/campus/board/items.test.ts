import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error Node needs the .ts extension, which tsconfig doesn't allow in imports
import { apply, bounds, changes, compare, find, layout, read, rub, sameItem, straight } from "./items.ts";
import type { Item, Step } from "./items";

const wide = (text: string) => text.length * 0.5; // every letter is half as wide as it is high
const item = (kind: Item["kind"], points: number[], more: Partial<Item> = {}): Item => ({ id: kind, kind, ink: "#26303d", size: 1, points, ...more });

test("rubbing the middle of a line leaves two lines", () => {
  const line = item("pen", [100, 100, 500, 100]);
  const left: Item[] = rub([line], 300, 100, 40, wide);
  assert.equal(left.length, 2);
  assert.ok(left[0].points.at(-2)! < 260 && left[1].points[0] > 340);
  assert.notEqual(left[0].id, left[1].id);
});

test("rubbing takes a whole arrow or text away, and changes nothing when it misses", () => {
  const items = [item("arrow", [0, 0, 100, 0]), item("text", [300, 300], { text: "cell" })];
  assert.deepEqual(rub(items, 50, 5, 20, wide).map((i: Item) => i.kind), ["text"]);
  assert.deepEqual(rub(items, 320, 320, 20, wide).map((i: Item) => i.kind), ["arrow"]);
  assert.equal(rub(items, 900, 900, 20, wide), items);
});

test("a tap finds the top item, the outline before the inside", () => {
  const items = [item("text", [100, 100], { text: "hello" }), item("box", [50, 50, 600, 400])];
  assert.equal(find(items, 120, 120, 10, wide)?.kind, "text");
  assert.equal(find(items, 400, 300, 10, wide)?.kind, "box");
  assert.equal(find(items, 900, 900, 10, wide), undefined);
});

test("text wraps at the edge of the board, also inside a long word", () => {
  const { lines } = layout(item("text", [1000, 0], { text: `one two three four five\n${"x".repeat(40)}` }), wide);
  assert.deepEqual(lines, ["one two three", "four five", "x".repeat(14), "x".repeat(14), "x".repeat(12)]);
  assert.ok(bounds(item("text", [1000, 0], { text: "x".repeat(40) }), wide)[2] <= 1536);
});

test("a long note keeps its words inside", () => {
  const { lines, font, h } = layout(item("note", [0, 0], { text: "photosynthesis turns light into sugar ".repeat(5) }), wide);
  assert.ok(lines.length * font * 1.2 <= h);
});

test("shift makes arrows straight and shapes even", () => {
  assert.deepEqual(straight("arrow", 0, 0, 100, 8).map(Math.round), [100, 0]);
  assert.deepEqual(straight("box", 0, 0, -30, 80), [-80, 80]);
});

test("undoing takes back what you did and leaves what somebody else drew meanwhile", () => {
  const [a, b, theirs] = [item("box", [0, 0, 9, 9], { id: "a" }), item("text", [1, 1], { id: "b", text: "x" }), item("arrow", [1, 1, 5, 5], { id: "c" })];
  const step: Step = compare([a, b], [{ ...a, points: [5, 5, 14, 14] }]);
  const now = apply(step.flatMap((s) => s.item ?? []), [{ id: "c", item: theirs }]);
  const undone = apply(now, step.map(({ id, was }) => ({ id, item: was })));
  assert.deepEqual(undone, [a, theirs, b]);
  assert.deepEqual(apply(undone, step), now);
});

test("what somebody else wiped is gone, but what the server forgot comes back", () => {
  const [mine, both, theirs] = [item("box", [0, 0, 9, 9], { id: "a" }), item("text", [1, 1], { id: "b", text: "x" }), item("arrow", [1, 1, 5, 5], { id: "c" })];
  const after = (all: number | undefined, mineIs: number, put: Item[], off: string[] = []) => apply([mine, both], changes([mine, both], { v: 9, put, off, all }, mineIs)).map((i: Item) => i.id).join("");
  assert.equal(after(7, 7, [{ ...both }, theirs]), "bc", "the same board: a was wiped while you were away");
  assert.equal(after(8, 7, [{ ...both }, theirs]), "abc", "another one: the server started again");
  assert.equal(after(8, 7, []), "ab");
  assert.equal(after(undefined, 7, [theirs], ["a"]), "bc");
});

test("a line that begins with an English word goes the way of its paragraph, and undo sees what a friend has changed", () => {
  const { lines, right } = layout(item("text", [2100, 0], { text: "אנחנו לומדים היום על Newton ועל הכוח שלו\nMore" }), wide);
  assert.ok(lines.length > 2 && lines.length === right.length);
  assert.deepEqual([right.slice(0, -1).every(Boolean), right.at(-1)], [true, false]);
  const mine = item("pen", [1.4, 2.2]);
  assert.ok(sameItem(mine, { ...mine, points: [1, 2] }) && sameItem(undefined, undefined));
  assert.ok(!sameItem(mine, { ...mine, points: [1, 3] }) && !sameItem(mine, undefined));
});

test("a broken or odd saved board loads what is good", () => {
  const good = item("text", [1, 2], { text: "hi", mark: "#ffe066" });
  assert.deepEqual(read(JSON.stringify([good, { ...good, points: [1, null] }, { ...good, kind: "virus" }, { ...good, ink: "url(x)" }, item("arrow", [1, 2]), 7])), [good]);
  for (const bad of [null, "", "{", "{}", "data:image/webp;base64,AAAA"]) assert.deepEqual(read(bad), []);
});
