import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as T from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Look } from "./people";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { changed, COVERS, EXTRAS, FACES, FEET, GLASSES, HATS, LEGS, OUTFITS, PRINTS, STYLES, WEARS } = await import("./people");
const { buildPerson, choose, paints, unpack } = await import("./person");

const file = readFileSync(new URL("../../public/models/person.glb", import.meta.url));
const model = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
const lists: Partial<Record<keyof Look, readonly unknown[]>> = { style: STYLES, wear: WEARS, print: PRINTS, legs: LEGS, feet: FEET, hat: HATS, glasses: GLASSES, extra: EXTRAS, face: FACES };
const source: GLTF = await new GLTFLoader().parseAsync(new Uint8Array(file).buffer, "");
const { parts, slots } = unpack(source, new T.MeshStandardMaterial()); // of the file, and what is made in person.ts

test("there is a part for every choice, and every part has a colour", () => {
  for (const [key, list] of Object.entries(lists))
    for (const value of list)
      for (const legs of LEGS) {
        const look = { ...OUTFITS[0], legs, [key]: value } as Look;
        for (const name of choose(look)) assert.ok(name in parts || ["chain", "sling"].includes(name), `${name} for ${key} ${value}`);
        for (const slot of slots) assert.ok(paints(look)[slot], slot);
      }
});

test("everything can be worn by everybody", () => {
  const person = buildPerson(source, OUTFITS[0], true);
  const mesh = person.group.getObjectByProperty("isSkinnedMesh", true) as T.SkinnedMesh;
  for (const [key, list] of Object.entries(lists))
    for (const value of list)
      for (const wide of [0, 1, 2] as const) {
        person.dress({ ...OUTFITS[0], wide, [key]: value });
        const { index, drawRange, attributes: { position } } = mesh.geometry;
        for (let i = 0; i < drawRange.count; i++) {
          const v = index!.getX(i);
          assert.ok(v < position.count && Math.hypot(position.getX(v), position.getY(v) - 1, position.getZ(v)) < 1.3, `${key} ${value}`);
        }
      }
  // The most that somebody can have on, still with 16-bit indices
  for (const extra of EXTRAS) person.dress({ ...OUTFITS[0], style: "braids", wear: "overalls", legs: "skirt", feet: "hightops", hat: "burger", glasses: "sun", extra, face: "whiskers" });
  assert.ok(mesh.geometry.attributes.position.count < 20000, `${mesh.geometry.attributes.position.count} corners`);
});

test("sleeves and trousers stay closed where they bend", () => {
  const { bones } = unpack(source, new T.MeshStandardMaterial());
  const low = bones.map(({ name }) => /^(foreArm|hand|shin|foot)/.test(name));
  for (const name of ["hoodie", "sweater", "jacketSleeves", "jerseySleeves", "tee", "arm", "jeans", "joggers"]) {
    const { count, position, bones: on, weights, index } = parts[name];
    const at = (v: number) => new T.Vector3().fromArray(position, v * 3);
    const four = [0, 1, 2, 3];
    for (let v = 0; v < count; v++) assert.equal(four.reduce((sum, k) => sum + Math.round(weights[v * 4 + k] * 255), 0), 255, `${name} ${v}`);
    const below = (v: number) => four.reduce((sum, k) => sum + (low[on[v * 4 + k]] ? weights[v * 4 + k] : 0), 0);
    const spot = (v: number) => at(v).multiplyScalar(4000).round().toArray().join();
    const sides = new Map<string, number>();
    for (let t = 0; t < index.length; t++) {
      const [a, b] = [index[t], index[t % 3 === 2 ? t - 2 : t + 1]];
      // A triangle that goes round the whole joint turns over when that bends
      assert.ok(Math.abs(below(a) - below(b)) < 0.75 || at(a).distanceTo(at(b)) < 0.045, `${name}: ${below(a)} to ${below(b)} over ${at(a).distanceTo(at(b))} m`);
      const [p, q] = [spot(a), spot(b)];
      if (p !== q) sides.set(p < q ? `${p} ${q}` : `${q} ${p}`, (sides.get(p < q ? `${p} ${q}` : `${q} ${p}`) ?? 0) + (p < q ? 1 : -1));
    }
    if (name !== "arm") assert.ok([...sides.values()].every((n) => n === 0), `${name} has a hole`); // an arm ends in its sleeve
  }
});

test("what covers the head hides the rest of it, and comes off for hair or glasses", () => {
  for (const hat of HATS.filter((h) => COVERS.includes(h))) {
    const look = { ...OUTFITS[0], hat, glasses: "round", face: "whiskers", style: "long" } as Look;
    assert.ok(!choose(look).some((name) => ["long", "round", "whiskers", "eyes"].includes(name)), hat);
    assert.equal(changed(look, { glasses: "sun" }).hat, "none");
    assert.equal(changed(look, { top: "#24262e" }).hat, hat);
  }
});

test("a cape stays whole and near whoever wears it, whatever they do", () => {
  const person = buildPerson(source, { ...OUTFITS[0], extra: "cape" }, false);
  const mesh = person.group.getObjectByProperty("isSkinnedMesh", true) as T.SkinnedMesh;
  let seconds = 0;
  for (const [pose, rate] of [["Walk", 30], ["Run", 30], ["Jump", 60], ["Run", 240], ["Sofa", 60], ["Sleep", 144], ["Stand", 60]] as const) {
    person.pose(pose, 1);
    for (let i = 0; i < 3 * rate; i++) {
      const delta = i % 50 ? 1 / rate : 0.1; // now and then a picture takes longer
      if (pose === "Run") person.group.position.z += 2 * delta;
      person.tick((seconds += delta));
    }
    const { position } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) assert.ok(Math.hypot(position.getX(i), position.getY(i) - 1, position.getZ(i)) < 1.6, `${pose} ${i}`);
  }
});

test("every pose has a clip", () => {
  const clips = model.animations.map((clip: { name: string }) => clip.name);
  for (const pose of ["Stand", "Sofa", "Beanbag", "Desk", "Walk", "Run", "Jump", "Dive", "Pile", "PileBack", "Under", "Cheer", "Cart", "Point", "Wave", "HandUp"]) assert.ok(clips.includes(pose), pose);
});
