import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { HATS, OUTFITS, PETS, readLook } = await import("./people");
const { plan } = await import("./pet");
const { buildPerson, unpack } = await import("./person");

const source = await new GLTFLoader().parseAsync(new Uint8Array(readFileSync(new URL("../../public/models/person.glb", import.meta.url))).buffer, "");
unpack(source, new T.MeshStandardMaterial());

test("it only climbs about on somebody who is quiet, and only on the floor when they stand", () => {
  const seen = new Set(Array.from({ length: 200 }, (_, t) => plan(t / 2, true, true)[0]));
  assert.deepEqual([...seen].sort(), ["floor", "head", "left", "right"]);
  for (let t = 0; t < 100; t += 0.5) {
    assert.notEqual(plan(t, true, false)[0], "floor");
    assert.deepEqual(plan(t, false, false), ["head", "sit"]);
  }
});

test("it stays on them, on every hat and in every pose, and goes when it is taken off", () => {
  const cats = (person: ReturnType<typeof buildPerson>) => {
    const all: T.SkinnedMesh[] = [];
    person.group.traverse((node) => node instanceof T.SkinnedMesh && node.geometry.attributes.color && all.push(node));
    return all;
  };
  for (const hat of HATS) {
    const person = buildPerson(source, { ...OUTFITS[0], hat, pet: "ginger" }, false);
    const cat = cats(person)[0].parent!;
    const at = new T.Vector3();
    let [low, high] = [9, 0];
    for (let s = 0; s < 60; s += 0.05) {
      if (s === 50) person.pose("Run", 3);
      person.tick(s);
      cat.updateWorldMatrix(true, false);
      cat.getWorldPosition(at);
      assert.ok(Math.hypot(at.x, at.z) < 0.75 && at.y > -0.01 && at.y < 2.5, `${hat} at ${s}: ${at.toArray()}`);
      [low, high] = [Math.min(low, at.y), Math.max(high, at.y)];
    }
    assert.ok(low < 0.05 && high > 1.7, `${hat}: ${low} to ${high}`);
    person.dress({ ...OUTFITS[0], pet: "none" });
    assert.equal(cats(person).length, 0);
  }
});

test("a cat that doesn't exist is no cat", () => {
  assert.equal(readLook({ pet: "tiger" }).pet, "none");
  for (const pet of PETS) assert.equal(readLook({ pet }).pet, pet);
});
