// node art/order.mjs [files] — puts the triangles of the models in an order in which neighbours follow each other, so that the
// graphics chip works out fewer corners twice. The triangles and the corners themselves stay as they are. Run it after the scripts that make models.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { MeshoptEncoder } from "meshoptimizer"; // comes with the types of three.js

/** How many corners a chip works out when it remembers the last sixteen. */
const work = (index) => {
  const at = new Map();
  let now = 0;
  for (const v of index) if (now - (at.get(v) ?? -99) >= 16) at.set(v, now++);
  return now;
};
/** Each triangle as text, from its lowest corner on, sorted: what has to stay the same. */
const same = (index) => Array.from({ length: index.length / 3 }, (_, t) => {
  const three = [...index.subarray(t * 3, t * 3 + 3)];
  const low = three.indexOf(Math.min(...three));
  return [...three.slice(low), ...three.slice(0, low)].join();
}).sort().join(" ");

await MeshoptEncoder.ready;
const files = process.argv.length > 2 ? process.argv.slice(2) : readdirSync("public/models").map((name) => `public/models/${name}`);
for (const file of files) {
  const data = readFileSync(file);
  const json = 20 + data.readUInt32LE(12);
  const { meshes, accessors, bufferViews } = JSON.parse(data.subarray(20, json));
  let [before, after] = [0, 0];
  for (const i of new Set(meshes.flatMap(({ primitives }) => primitives.filter(({ mode = 4 }) => mode === 4).map(({ indices }) => indices)))) {
    if (i === undefined) continue;
    const { bufferView, byteOffset = 0, componentType, count } = accessors[i];
    const Kind = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array }[componentType];
    const start = data.byteOffset + json + 8 + (bufferViews[bufferView].byteOffset ?? 0) + byteOffset;
    const old = Uint32Array.from(new Kind(data.buffer.slice(start, start + count * Kind.BYTES_PER_ELEMENT)));
    const index = old.slice();
    const [remap] = MeshoptEncoder.reorderMesh(index, true, false); // it numbers the corners anew as well: back to what they are called here
    const back = new Map(Array.from(remap, (to, from) => [to, from]));
    for (let k = 0; k < count; k++) index[k] = back.get(index[k]);
    if (same(index) !== same(old)) throw new Error(`${file}: other triangles than before`);
    before += work(old);
    after += Math.min(work(index), work(old));
    if (work(index) >= work(old)) continue;
    data.set(new Uint8Array(Kind.from(index).buffer), start - data.byteOffset);
  }
  writeFileSync(file, data);
  console.log(`${file}: ${before} corners to work out, now ${after} (${Math.round((after / before - 1) * 100)}%)`);
}
