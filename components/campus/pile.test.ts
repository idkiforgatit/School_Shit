import assert from "node:assert/strict";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import { test } from "node:test";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { clearing, createPile, feet, times } = await import("./pile");
const { createWalker } = await import("./walker");
const { outside } = await import("./walk");
const { lasts } = await import("./calls");
const { areaAt, wallSolids } = await import("./plan");

const seen: string[] = [];
const kid = (x: number, z: number, solids: ReturnType<typeof outside>) => {
  const group = { position: { set() {} }, rotation: { set() {} }, scale: { y: 1 } };
  const walker = createWalker({ group, pose: (name: string) => void seen.push(name) } as never, { x, z, turn: 0, pose: "Stand" }, solids, false);
  return { walker, person: { feel() {} } as never };
};

test("there is room for a heap in a free room and beside a wall, but not in a cupboard", () => {
  const room = outside(12, 12);
  assert.ok(feet({ x: 0, z: 0 }, room).length === 12);
  const beside = clearing({ x: 5.6, z: 0 }, room)!;
  assert.ok(beside.x < 5 && feet(beside, room).length > 5, JSON.stringify(beside));
  assert.equal(clearing({ x: 0, z: 0 }, outside(1.4, 1.4)), undefined);
});

test("there is always room for one, wherever in the lounge you sit", () => {
  const solids = [...wallSolids(), { x0: -4.6, x1: -1.4, z0: -5.2, z1: -1.5 }]; // you are in the middle of all this
  const middle = clearing({ x: -3, z: -4.6 }, solids);
  assert.ok(middle && feet(middle, solids).length > 2, JSON.stringify(middle));
});

test("nobody jumps in from another room through an open door", () => {
  const walls = wallSolids();
  for (let x = -7; x < 21; x += 0.5)
    for (const z of [-4.5, -3, 0, 4]) {
      const middle = clearing({ x, z }, walls);
      if (!middle) continue;
      for (const { turn, far } of feet(middle, walls)) assert.equal(areaAt(middle.x + Math.sin(turn) * (far - 0.01), middle.z + Math.cos(turn) * (far - 0.01)), areaAt(x, z), `${x} ${z}`);
    }
});

test("the next one can be called as soon as this one is over", () => {
  for (const n of [3, 5, 7, 8, 9, 16, 23]) {
    const spare = lasts({ joined: Array(n) } as never) / 1000 - times(n).end;
    assert.ok(spare >= 0 && spare < 0.2, `${n}: ${spare}`);
  }
});

test("everybody ends up on top of who it is for, higher and higher, and stands on free floor afterwards", () => {
  const solids = [...outside(14, 14), { x0: 1, x1: 2.2, z0: 0.4, z1: 1.4 }];
  const middle = clearing({ x: 0, z: 0 }, solids)!;
  const kids = [kid(-6, 5, solids), kid(5, 5, solids), kid(0, -5, solids), undefined, kid(6, -6, solids)];
  const target = kid(0, 0, solids);
  const pile = createPile({ middle, kids, target, out: false, solids, calm: false });
  const plan = times(kids.length);
  for (let t = 0; t < plan.land(4) + 1; t += 1 / 30) {
    const { x, y, z } = pile.tick(t);
    assert.ok(Number.isFinite(x + y + z));
  }
  const high = kids.filter(Boolean).map((k) => k!.walker.at.y);
  assert.deepEqual(high, high.toSorted((a, b) => a - b));
  for (const k of [...kids, target]) if (k) assert.ok(Math.hypot(k.walker.at.x - middle.x, k.walker.at.z - middle.z) < 0.4);
  for (let t = plan.land(4) + 1; t < pile.end; t += 1 / 30) pile.tick(t);
  pile.leave();
  for (const k of [...kids, target]) if (k) assert.ok(k.walker.at.y === 0 && !solids.some((s) => k.walker.at.x > s.x0 && k.walker.at.x < s.x1 && k.walker.at.z > s.z0 && k.walker.at.z < s.z1));
  for (const pose of ["Run", "Dive", "Pile", "PileBack", "Under", "Cheer"]) assert.ok(seen.includes(pose), pose);
});

test("23 of them fit on one: no higher than eight, nobody inside somebody else, and everybody lands on free floor", () => {
  const solids = [...outside(14, 14), { x0: 1.6, x1: 2.6, z0: -1, z1: 1 }];
  const middle = { x: 0, z: 0 };
  const kids = Array.from({ length: 23 }, (_, i) => kid(-5 + (i % 6), 3 + Math.floor(i / 6), solids));
  const pile = createPile({ middle, kids, target: kid(0, 0, solids), out: false, solids, calm: true });
  const plan = times(23);
  assert.ok(plan.end < times(8).end + 0.01);
  for (let t = 0; t < plan.land(22) + 1; t += 1 / 30) pile.tick(t);
  const spots = () => kids.map((k) => ({ ...k.walker.at }));
  const near = (all: ReturnType<typeof spots>, high: number) => all.flatMap((a, i) => all.slice(i + 1).filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.15 && Math.abs(a.y - b.y) < high));
  assert.ok(Math.max(...spots().map((s) => s.y)) < 1.7 && near(spots(), 0.1).length === 0);
  for (let t = plan.land(22) + 1; t < pile.end; t += 1 / 30) pile.tick(t);
  assert.equal(near(spots(), 1).length, 0);
  for (const { x, z } of spots()) assert.ok(!solids.some((s) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1), `${x} ${z}`);
});

test("on somebody round the heap starts higher, and they look out at the front", () => {
  const solids = outside(14, 14);
  const lowest = [undefined, 0.6].map((high) => {
    const kids = [kid(3, 3, solids), kid(-3, 3, solids)];
    const target = { ...kid(0, 0, solids), high };
    const pile = createPile({ middle: { x: 0, z: 0 }, kids, target, out: false, solids, calm: true });
    pile.tick(times(2).land(1) + 1);
    if (high) assert.equal(target.walker.at.turn, 0);
    return Math.min(...kids.map((k) => k.walker.at.y));
  });
  assert.ok(lowest[1] > lowest[0] + 0.3 && lowest[1] < 0.7, String(lowest));
});

test("who got away stands beside the heap", () => {
  const solids = outside(14, 14);
  const target = kid(0, 0, solids);
  const pile = createPile({ middle: { x: 0, z: 0 }, kids: [kid(3, 3, solids), kid(-3, 3, solids)], target, out: true, solids, calm: false });
  for (let t = 0; t < 6; t += 1 / 30) pile.tick(t);
  assert.ok(Math.hypot(target.walker.at.x, target.walker.at.z) > 1.2);
});
