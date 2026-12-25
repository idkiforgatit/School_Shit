import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { randomUUID } from "node:crypto";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { createRooms, IN_VOICE } = await import("./meet.ts" as string);
const { loudness } = await import("./near.ts" as string);

type Part = { port: { postMessage: (data: { packet: Uint8Array; talking: boolean }) => void; onmessage: (event: { data: Uint8Array }) => void }; process: (input: Float32Array[][], output: Float32Array[][]) => boolean };
/** The sound thread of a browser with this many samples a second. */
function thread(sampleRate: number) {
  const parts: Record<string, new () => Part> = {};
  runInNewContext(readFileSync(new URL("../../public/sound/voice.js", import.meta.url), "utf8"), {
    sampleRate, AudioWorkletProcessor: class { port = {}; }, registerProcessor: (name: string, part: new () => Part) => void (parts[name] = part),
  });
  return parts;
}
/** Says `sound` into a microphone. */
function say(rate: number, seconds: number, sound: (t: number) => number) {
  const mouth = new (thread(rate).mouth)();
  const packets: { packet: Uint8Array; talking: boolean; at: number }[] = [];
  let at = 0;
  mouth.port.postMessage = (data) => void packets.push({ ...data, at: at / rate });
  for (; at < seconds * rate; at += 128) mouth.process([[Float32Array.from({ length: 128 }, (_, i) => sound((at + i) / rate))]], []);
  return packets;
}
/** Plays what arrives `late` seconds after it was said. */
function listen(rate: number, seconds: number, packets: ReturnType<typeof say>, late: (i: number) => number) {
  const ear = new (thread(rate).ear)();
  const out: number[] = [];
  let next = 0;
  for (let n = 0; n < seconds * rate; n += 128) {
    while (next < packets.length && packets[next].at + late(next) <= n / rate) ear.port.onmessage({ data: packets[next++].packet });
    const block = new Float32Array(128);
    ear.process([], [[block]]);
    out.push(...block);
  }
  return out;
}
/** How much of it is that tone, and how much is anything else, in dB. */
function purity(out: number[], rate: number, hz: number) {
  let [a, b, all] = [0, 0, 0];
  for (const [i, v] of out.entries()) {
    a += v * Math.cos((2 * Math.PI * hz * i) / rate);
    b += v * Math.sin((2 * Math.PI * hz * i) / rate);
    all += v * v;
  }
  const tone = (2 * (a * a + b * b)) / out.length;
  return { loud: Math.sqrt((2 * tone) / out.length), clean: 10 * Math.log10(tone / Math.max(1e-9, all - tone)) };
}

test("a voice comes out as it went in, whatever the sound cards", () => {
  for (const [from, to] of [[48000, 48000], [44100, 48000], [48000, 44100], [16000, 48000]]) {
    const packets = say(from, 1.5, (t) => 0.3 * Math.sin(2 * Math.PI * 700 * t));
    const out = listen(to, 1.5, packets, () => 0.01).slice(to * 0.5, to * 1.3);
    const { loud, clean } = purity(out, to, 700);
    if (process.env.SHOW) console.log(from, to, loud.toFixed(3), clean.toFixed(1), "dB");
    assert.ok(Math.abs(loud - 0.3) < 0.02 && clean > 25, `${from} to ${to}: ${loud} ${clean}`);
  }
});

test("silence isn't sent, and a word isn't cut off", () => {
  const packets = say(48000, 3, (t) => 0.001 * Math.sin(t * 9000) + (t > 1 && t < 1.5 ? 0.2 * Math.sin(2 * Math.PI * 300 * t) : 0));
  assert.ok(packets.length > 25 && packets.length < 55, `${packets.length} packets`);
  assert.ok(packets[0].at < 1.03 && packets.at(-1)!.talking === false);
  assert.ok(packets.every(({ packet }) => packet.length === 243));
});

test("a line that stutters makes it later but not broken, and a long hold-up is caught up", () => {
  const packets = say(48000, 6, (t) => 0.3 * Math.sin(2 * Math.PI * 500 * t));
  let last = 0;
  const jumpy = packets.map((p, i) => (last = Math.max(last, p.at + 0.02 + ((i * 7919) % 50) / 1000)) - p.at); // 20 to 70 ms, in order as on a real line
  const quiet = (out: number[]) => out.filter((_, i) => i % 128 === 0 && out.slice(i, i + 128).every((v) => Math.abs(v) < 0.01)).length * (128 / 48);
  const missing = quiet(listen(48000, 6, packets, (i) => jumpy[i]).slice(48000 * 2, 48000 * 5.8));
  assert.ok(missing < 80, `${missing} ms are missing`);
  const stuck = listen(48000, 6, packets, (i) => (packets[i].at > 2 && packets[i].at < 3 ? 3.02 - packets[i].at : 0.02));
  // The end comes when it is said, not a second later
  assert.ok(stuck.slice(48000 * 3.3, 48000 * 5.9).some((v) => Math.abs(v) > 0.2));
  const after = say(48000, 1, () => 0);
  assert.equal(after.length, 0);
});

test("you hear who is near you, less through a wall, and not from far away", () => {
  const at = (x: number, z: number, race = 0) => ({ x, z, race });
  assert.equal(loudness(at(0, 0), at(1, 1)), 1);
  assert.ok(loudness(at(0, 0), at(7, 0)) < 1 && loudness(at(-7, 0), at(1, 0)) > 0.2);
  assert.ok(loudness(at(6, 0), at(9, 0)) < loudness(at(3, 0), at(6, 0)), "the hall is behind a wall");
  assert.equal(loudness(at(0, 0), at(307, 0)), 0, "the basement");
  assert.equal(loudness(at(0, 0, 9), at(307, 0, 9)), 1, "in one race");
  assert.ok(loudness(at(11.5, -4), at(20.5, 4)) >= 0.7, "a class");
  assert.equal(loudness(at(2, 3), at(9, -4)), loudness(at(9, -4), at(2, 3)));
});

test("a group hears each other anywhere, and nobody else hears it", () => {
  const all = createRooms(() => 0);
  const room = randomUUID();
  const keys = Array.from({ length: 4 }, () => randomUUID() as string);
  let now = 1000;
  const places = [0, 1, 300, 2]; // the third one is in the basement
  const tell = (i: number, words: object[] = [], voice = IN_VOICE) =>
    all.hello(room, { key: keys[i], state: [places[i], 0, 0, 0, 0, 0, 0, voice], seen: 0, version: 0, profile: { name: `P${i}`, look: 0, shy: false }, words }, (now += 10));
  const ears = (i: number) => all.ears(room, keys[i]).keys.map((k: string) => keys.indexOf(k)).sort();
  for (const i of [0, 1, 2, 3]) tell(i);
  assert.deepEqual([0, 1, 2, 3].map(ears), [[1, 3], [0, 3], [], [0, 1]]);

  // 0 invites 2. Until somebody comes everything stays as it is
  const rang = tell(0, [{ kind: "ring", n: [3] }]);
  const group = rang.group;
  assert.ok(group > 0);
  assert.deepEqual(rang.said.at(-1).n, [3, group]);
  assert.deepEqual(ears(0), [1, 3]);
  // Who wasn't invited can't come in, also when they know the number
  assert.equal(tell(1, [{ kind: "join", of: group }]).group, 0);
  assert.equal(tell(3, [{ kind: "join", of: group }]).group, 0);
  assert.equal(tell(2, [{ kind: "join", of: group }]).group, group);
  tell(0, [{ kind: "ring", n: [4, 77] }]);
  assert.equal(tell(3, [{ kind: "join", of: group }]).group, group);
  assert.deepEqual([0, 1, 2, 3].map(ears), [[2, 3], [], [0, 3], [0, 2]]);
  assert.equal(tell(1).guests.find((g: { id: number }) => g.id === 1).group, group, "everybody sees who is in it");

  tell(3, [], 0); // without voice chat you hear nothing
  assert.deepEqual(ears(0), [2]);
  assert.deepEqual(ears(3), []);
  assert.equal(all.voices(room, now), 3);
  tell(2, [{ kind: "quit" }]);
  assert.deepEqual([0, 1, 2].map(ears), [[], [], []]);
  all.leave(room, keys[3]);
  assert.deepEqual([0, 1].map(ears), [[1], [0]], "the last one of a group is just here");
});
