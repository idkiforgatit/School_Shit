import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as T from "three";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { moves, PACE } = await import("./dances");
const { ABOUT, EMOTES } = await import("./emotes");

// The bones as they are in the model
const file = readFileSync(new URL("../../public/models/person.glb", import.meta.url));
const { nodes, scenes } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { nodes: { name: string; children?: number[]; translation?: [number, number, number] }[]; scenes: { extras: { bones: string[] } }[] };
const names = scenes[0].extras.bones;
const holder = (name: string) => nodes.find((n) => n.children?.some((c) => nodes[c].name === name));
const place = (name: string): T.Vector3 => {
  const up = holder(name);
  return new T.Vector3(...(nodes.find((n) => n.name === name)!.translation ?? [0, 0, 0])).add(up ? place(up.name) : new T.Vector3());
};
const plan = names.map((name) => ({ name, up: names.indexOf(holder(name)!.name), at: place(name) }));
const clips = moves(plan);

/** Everybody's bones at a moment of a clip. */
function pose(clip: T.AnimationClip, time: number) {
  const root = new T.Group();
  const bones = plan.map(({ name }) => Object.assign(new T.Bone(), { name }));
  plan.forEach(({ up, at }, i) => {
    bones[i].position.copy(at).sub(up < 0 ? new T.Vector3() : plan[up].at);
    (up < 0 ? root : bones[up]).add(bones[i]);
  });
  const mixer = new T.AnimationMixer(root);
  mixer.clipAction(clip).play();
  mixer.setTime(time);
  root.updateMatrixWorld(true);
  return (name: string) => bones[names.indexOf(name)].getWorldPosition(new T.Vector3());
}

test("every move has a clip that is long enough and ends where it began", () => {
  for (const name of EMOTES) {
    const clip = clips.find((c) => c.name === name)!;
    const { long } = ABOUT[name];
    assert.ok(clip && (!long || clip.duration <= long * 0.5 || clip.duration >= long), name);
    if (long) continue;
    for (const track of clip.tracks) {
      const size = track.getValueSize();
      const [first, last] = [track.values.slice(0, size), track.values.slice(-size)];
      // A turn and its opposite are the same turn
      const same = Math.min(...[1, -1].map((s) => Math.max(...first.map((v, i) => Math.abs(v - s * last[i])))));
      assert.ok(same < 0.02, `${name} ${track.name} jumps by ${same}`);
    }
  }
});

test("nobody sinks into the floor or comes apart", () => {
  for (const clip of clips)
    for (let k = 0; k < 20; k++) {
      const at = pose(clip, (k / 20) * clip.duration);
      for (const name of ["footL", "footR", "toeL", "toeR", "handL", "handR", "head", "hips"]) assert.ok(at(name).y > -0.02, `${clip.name} ${name} ${at(name).y}`);
      assert.ok(Math.abs(at("shinL").distanceTo(at("footL")) - 0.385) < 0.01, clip.name);
    }
});

test("hands meet for a clap and a heart", () => {
  for (const [name, near] of [["Clap", 0.08], ["Heart", 0.16]] as const) {
    const at = pose(clips.find((c) => c.name === name)!, 0);
    assert.ok(at("handL").distanceTo(at("handR")) < near, name);
  }
});

test("a foot on the floor stays where it is while you walk or run", () => {
  for (const [name, from, till] of [["Walk", 0.12, 0.28], ["Run", 0.07, 0.16]] as const) {
    const clip = clips.find((c) => c.name === name)!;
    const toe = (u: number, side = "L") => pose(clip, u * clip.duration)(`foot${side}`);
    const goes = (toe(till).z - toe(from).z) / ((till - from) * clip.duration);
    assert.ok(Math.abs(goes + PACE[name]) < 0.15, `${name} slides by ${goes + PACE[name]} m/s`);
    assert.ok(Math.abs(toe(from).z - toe(from + 0.5, "R").z) < 0.01, `${name} limps`);
  }
});
