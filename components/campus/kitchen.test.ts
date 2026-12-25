// What people hold, and when it is golden.
import assert from "node:assert/strict";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { BITES, brown, BURNT, done, FOODS, GOLDEN, numberOf, pack, right, unpack } = await import("./recipes");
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
console.log("ok");
