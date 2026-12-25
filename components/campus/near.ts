// Who hears whom. The server uses it to send a voice only to who may hear it, and your browser for how loud it is.
import { areaAt } from "./plan";

const CLOSE = 3; // metres: as loud as it gets
const FAR = 15; // and from here you hear nothing
const WALL = 5; // a wall is like so many metres more

/** Somebody's place, and the race or the game they are in, if any. */
export type Ear = { x: number; z: number; race: number };

/** How loud people hear each other who aren't in a group, from 0 to 1. */
export function loudness(a: Ear, b: Ear) {
  if (a.race && a.race === b.race) return 1; // against each other in a game
  const [here, there] = [areaAt(a.x, a.z), areaAt(b.x, b.z)];
  const far = Math.hypot(a.x - b.x, a.z - b.z) + (here === there ? 0 : WALL);
  const loud = Math.max(0, Math.min(1, (FAR - far) / (FAR - CLOSE))) ** 1.5;
  return here === "class" && there === "class" ? Math.max(0.7, loud) : loud; // a class hears each other
}
