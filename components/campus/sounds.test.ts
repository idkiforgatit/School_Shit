import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { baked, NAMES, versionsOf } = await import("./sounds");
const { echo, heard, looped, RATE } = await import("./synth");

test("every sound is there, doesn't crackle and ends in silence", () => {
  for (const name of NAMES) {
    const all = Array.from({ length: versionsOf(name) }, (_, i) => baked(name, i));
    for (const wave of all) {
      const peak = wave.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
      assert.ok(peak > 0.005 && peak < 0.96, `${name} peaks at ${peak}`);
      const tail = wave.slice(-Math.round(RATE * 0.004)).reduce((most, v) => Math.max(most, Math.abs(v)), 0);
      assert.ok(tail < 0.02, `${name} is cut off at ${tail}`);
      const first = wave.findIndex((v) => Math.abs(v) > peak * 0.05);
      assert.ok(first < RATE * 0.12, `${name} starts ${first / RATE} s late`);
    }
    if (all.length > 1) assert.ok(all[0].some((v, i) => Math.abs(v - all[1][i]) > 0.001), `${name} has the same version twice`);
  }
});

test("a loop has no click where it starts again", () => {
  const wave = looped(Float32Array.from({ length: RATE * 2 }, (_, i) => Math.sin(i / 40)), 0.5);
  assert.ok(Math.abs(wave[0] - wave.at(-1)!) < 0.05);
});

test("an echo dies out", () => {
  const answer = echo(1.2, 0.4, 1);
  assert.ok(heard(answer.slice(0, RATE / 5)) > 20 * heard(answer.slice(-RATE / 5)));
});
