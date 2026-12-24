// What the TV (tv.ts), the kitchen (kitchen.ts) and everything else that reacts (pokes.ts) get from the world, and what they give it.
import type { DOING } from "./friends";
import type { Paint, Person, Vec3 } from "./kit";
import type { Near } from "./player";
import type { Shared } from "./shared";
import type { Stage } from "./stage";
import type { Kind } from "./things";
import type { Solid } from "./walk";
import type { Walker } from "./walker";
import type * as T from "three";

export type Room = {
  stage: Stage;
  /** The sides of the lounge's walls that you see from inside: what hangs on one hides with it. x runs along the wall to the right, z out of it. */
  walls: { north: T.Object3D; south: T.Object3D; west: T.Object3D; /** To the hall, with the kitchen. */ east: T.Object3D };
  /** What stands in the lounge goes in here: it is hidden when nobody can see in. */
  things: T.Object3D;
  /** For `merge`: what stands inside is lit like the building. */
  inside: Exclude<Paint, string>;
  /** The bulbs of the string lights. */
  bulbs: T.MeshBasicMaterial;
  /** Turns a lamp down, 0 to 1: 0 is the one at the sofa, 1 the kitchen, 2 the tables. */
  dim: (i: number, to: number) => void;
  font: string;
  shared: Shared;
  you: Walker;
  /** Where you can't walk. What you add or take away goes for everybody who walks by hand. */
  blocks: Solid[];
  /** Everybody who is here now, you first (`i` is 0). `doing` has the bits of friends.ts; the computer's friends have none. */
  people: () => { i: number; at: Walker["at"]; person?: Person; doing: number }[];
  /** A line at a thing, for a few seconds: what happened, or something to read. */
  note: (text: string, at: Vec3) => void;
  /** Asks one question about what you learn. `done` hears whether you knew it, or nothing when you closed it. */
  ask: (title: string, done: (right?: boolean) => void) => void;
  /** Starts using a thing right where you are. */
  use: (kind: Kind) => void;
};

/** Something you can do somewhere: like `Near`, and from how far its middle, in metres. `sitting` is for what you reach from a seat. */
export type Poke = Near & { act: () => void; reach?: number; sitting?: boolean };

export type Toy = {
  /** What you can do now. The nearest one gets the button. */
  pokes: () => Poke[];
  /** Call every frame. */
  tick: (seconds: number, delta: number) => void;
};
export type { DOING };
