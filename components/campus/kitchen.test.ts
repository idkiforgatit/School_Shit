// What people hold, when it is golden, and how the giant burger is eaten.
import assert from "node:assert/strict";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { biteAt, BITES, brown, BURNT, done, falls, FOODS, GOLDEN, highOf, LAYERS, numberOf, pack, packBurger, right, ROWS, SIDES, unpack, unpackBurger } = await import("./recipes");
const { DOING } = await import("./friends");

// In the hand: what everybody sees comes through as it is, beside the other bits of `doing`
assert.ok(FOODS.length < 64);
for (const held of [{ what: 1, bites: 0, flaws: 0, done: "golden" }, { what: FOODS.length, bites: BITES - 1, flaws: 7, done: "burnt" }, { what: numberOf("melon"), bites: 2, flaws: 3, done: "raw" }] as const)
  assert.deepEqual(unpack(pack(held) + DOING.hand + DOING.away), held);
assert.equal(pack(), 0);
assert.equal(unpack(DOING.wave), undefined);
assert.equal(unpack(63 * 64), undefined, "what nobody knows is nothing");
assert.deepEqual([0, 1, 2, 4, 5, 7].map(right), [3, 2, 2, 2, 1, 0]);

// The oven
assert.deepEqual([0, GOLDEN - 0.1, GOLDEN, BURNT - 0.1, BURNT, 999].map(done), ["raw", "raw", "golden", "golden", "burnt", "burnt"]);
for (let s = 0; s < 40; s += 0.5) assert.ok(brown(s + 0.5) >= brown(s));
assert.equal(brown(GOLDEN), 1);
assert.equal(brown(99), 2);

// The burger: nearly up to the ceiling at 3.8 m, with room for its flag
assert.ok(highOf(LAYERS.length) > 2.9 && highOf(LAYERS.length) < 3.45, `${highOf(LAYERS.length)}`);
for (const burger of [{ layers: 1, bites: [] }, { layers: 23, bites: [0, 13, 14, 27, 28, 39] }]) assert.deepEqual(unpackBurger(packBurger(burger)), burger);
assert.ok(packBurger({ layers: 23, bites: Array.from({ length: SIDES * ROWS }, (_, b) => b) }).every((n) => n < 1e5), "shared.ts takes no larger numbers");
assert.deepEqual(unpackBurger([]), { layers: 1, bites: [] });
assert.deepEqual(unpackBurger([NaN, -1]).layers, 1);

/** Everybody eats, from `sides` in turn, until it falls or is gone. */
function feast(layers: number, sides: number[]) {
  const burger = { layers, bites: [] as number[] };
  for (let n = 0; n < 99; n++) {
    const place = biteAt(burger, sides[n % sides.length]);
    assert.ok(place !== undefined, "there is always something to eat until it falls");
    assert.ok(!burger.bites.includes(place));
    burger.bites.push(place);
    if (falls(burger) !== undefined) return burger.bites.length;
  }
  assert.fail("it never ends");
}
assert.equal(biteAt({ layers: 1, bites: [] }, 0) === undefined || biteAt({ layers: 1, bites: [] }, 0)! % ROWS === 0, true, "a bun alone is bitten at the bottom or not at all");
for (const layers of [6, 12, LAYERS.length]) {
  const [alone, all] = [feast(layers, [2]), feast(layers, [0, 4, 1, 5, 2, 6, 3, 7])];
  assert.ok(alone < all, "it falls sooner when everybody eats from the same side");
  assert.ok(all <= SIDES * ROWS * 0.7);
}
assert.ok(feast(LAYERS.length, [2]) >= 6);
console.log("ok");
