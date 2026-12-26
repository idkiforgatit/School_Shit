import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { baked, NAMES, versionsOf } = await import("./sound-recipes");
const { REST } = await import("./sounds");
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

/** How much of it, 0 to 1, is as high as a whistle that hurts: from 2.5 to 5 kHz, where ears are the sharpest. */
function shrill(wave: Float32Array) {
  const N = 1024;
  let [sharp, all] = [0, 0];
  for (let from = 0; from + N <= wave.length; from += 4 * N) for (let k = 4; k < N / 2; k += 2) {
    let [re, im] = [0, 0];
    for (let i = 0; i < N; i++) {
      const v = wave[from + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
      re += v * Math.cos((2 * Math.PI * k * i) / N);
      im += v * Math.sin((2 * Math.PI * k * i) / N);
    }
    const pitch = (k * RATE) / N;
    all += re * re + im * im;
    if (pitch > 2500 && pitch < 5000) sharp += re * re + im * im;
  }
  return sharp / (all || 1);
}

test("nothing that lasts is shrill, and what sounds by itself leaves you alone", () => {
  for (const name of NAMES) {
    const wave = baked(name, 0);
    if (wave.length < RATE * 0.5 || heard(wave) < 0.012) continue; // a click or a cricket far away can be high
    const much = shrill(wave) * heard(wave);
    assert.ok(much < 0.025, `${name} hurts: ${much.toFixed(3)}`);
  }
  assert.ok(REST >= 5, `something sounds every ${REST} seconds`);
});
