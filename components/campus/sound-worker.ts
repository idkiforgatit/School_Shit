// Makes all sounds next to the game instead of in between its pictures, see `warm` in sounds.ts.
import { baked, NAMES, versionsOf } from "./sound-recipes";

for (const name of NAMES) {
  const waves = Array.from({ length: versionsOf(name) }, (_, i) => baked(name, i));
  postMessage({ name, waves }, { transfer: waves.map((wave) => wave.buffer) });
}
close();
