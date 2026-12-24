// What there is to bake and to eat, how long it takes in the oven, and how the giant burger goes. No 3D in here: that is in food.ts, kitchen.ts and burger.ts.
import { carried, carry } from "./friends";
import { later } from "./say";

/** `crumb` is its colour inside. `sound` is what a bite of it is like; what you `drink` gets no holes. */
export type Food = { prop: string; name: string; crumb: string; sound: "crunch" | "soft" | "slurp"; cut?: "ring" | "heap" };

export const RECIPES: Food[] = [
  { prop: "croissant", name: later("Croissant"), crumb: "#f6e0a8", sound: "crunch" },
  { prop: "cookie", name: later("Cookie"), crumb: "#c98f4c", sound: "crunch" },
  { prop: "pizza", name: later("Pizza"), crumb: "#f0d08c", sound: "soft" },
  { prop: "burekas", name: later("Burekas"), crumb: "#f4e2b0", sound: "crunch" },
  { prop: "roll", name: later("Cinnamon roll"), crumb: "#dca766", sound: "soft" },
  { prop: "donut", name: later("Donut"), crumb: "#f3d596", sound: "soft", cut: "ring" },
  { prop: "cake", name: later("Birthday cake"), crumb: "#e9bf72", sound: "soft" },
  { prop: "pancakes", name: later("Pancakes"), crumb: "#efcf8b", sound: "soft" },
  { prop: "popcorn", name: later("Popcorn"), crumb: "#f7e7b4", sound: "crunch", cut: "heap" },
  { prop: "brownie", name: later("Brownie"), crumb: "#4a2413", sound: "soft" },
  { prop: "challah", name: later("Challah"), crumb: "#f6e3b2", sound: "soft" },
  { prop: "waffle", name: later("Waffle"), crumb: "#f0cd85", sound: "crunch" },
];
/** What you can carry: a number below 64 is one more than its place in here. Only add at the end. */
export const FOODS: Food[] = [
  ...RECIPES,
  { prop: "apple", name: later("Apple"), crumb: "#f8efcf", sound: "crunch" },
  { prop: "melon", name: later("Watermelon"), crumb: "#e8464a", sound: "slurp" },
  { prop: "ice-pop", name: later("Ice pop"), crumb: "#ef8a4a", sound: "crunch" },
  { prop: "can-cherry", name: later("Cherry soda"), crumb: "", sound: "slurp" },
  { prop: "can-lemon", name: later("Lemon soda"), crumb: "", sound: "slurp" },
  { prop: "can-berry", name: later("Berry soda"), crumb: "", sound: "slurp" },
  { prop: "mug-cocoa", name: later("Hot cocoa"), crumb: "", sound: "slurp" },
  { prop: "mug-tea", name: later("Mint tea"), crumb: "", sound: "slurp" },
];
export const numberOf = (prop: string) => FOODS.findIndex((food) => food.prop === prop) + 1;
/** It is gone after this many. */
export const BITES = 5;

/** What wrong answers do to the dough, as bits: the first gets salt, the second is flat, and in the third is a spoon. */
export const FLAWS = [
  { bit: 1, says: later("Oops, that was salt, not sugar.") },
  { bit: 2, says: later("Oops, you forgot the yeast. It will be flat.") },
  { bit: 4, says: later("Oops, you dropped the spoon in the dough.") },
] as const;
const [SALT, FLAT, SPOON] = FLAWS.map(({ bit }) => bit);
export { FLAT, SALT, SPOON };
/** How many answers were right. */
export const right = (flaws: number) => 3 - FLAWS.filter(({ bit }) => flaws & bit).length;
export const sizeOf = (flaws: number) => 0.85 + right(flaws) * 0.13;

export type Done = "raw" | "golden" | "burnt";
const DONE: Done[] = ["golden", "raw", "burnt"]; // nothing that comes from a fridge is raw
/** Seconds in the oven: from here it is golden, and from there burnt. */
export const [GOLDEN, BURNT] = [9, 18];
export const done = (seconds: number): Done => (seconds < GOLDEN ? "raw" : seconds < BURNT ? "golden" : "burnt");
/** How brown it is: 0 is dough, 1 golden, 2 coal. */
export const brown = (seconds: number) => Math.min(2, seconds < GOLDEN ? (seconds / GOLDEN) ** 2 : 1 + Math.max(0, seconds - BURNT + 1.5) / 4);

/** What somebody has in their hand or what lies on the bar. `flaws` as above. */
export type Held = { what: number; bites: number; flaws: number; done: Done };
/** As a number for `doing` in friends.ts: `carry` with how it turned out in the bits above it. */
export const pack = (held?: Held) => (held ? carry(held.what, held.bites) + (held.flaws + DONE.indexOf(held.done) * 8) * 32768 : 0);
export function unpack(doing: number): Held | undefined {
  const { what, bites } = carried(doing);
  const how = (doing >> 15) & 31;
  return FOODS[what - 1] && { what, bites: Math.min(bites, BITES - 1), flaws: how & 7, done: DONE[how >> 3] ?? "golden" };
}

/* ---------- the burger ---------- */

/** From the plate up, and how much higher each makes it, in metres. */
export const LAYERS: { prop: string; name: string; high: number }[] = [
  { prop: "bun-bottom", name: later("Add the bun"), high: 0.18 },
  { prop: "lettuce", name: later("Add lettuce"), high: 0.05 },
  { prop: "tomato", name: later("Add tomato"), high: 0.085 },
  { prop: "patty", name: later("Add the meat"), high: 0.155 },
  { prop: "cheese", name: later("Add cheese"), high: 0.035 },
  { prop: "onion-rings", name: later("Add onion rings"), high: 0.17 },
  { prop: "ketchup", name: later("Add ketchup"), high: 0.04 },
  { prop: "bun-middle", name: later("Add another bun"), high: 0.145 },
  { prop: "patty", name: later("Add more meat"), high: 0.155 },
  { prop: "cheese", name: later("Add more cheese"), high: 0.035 },
  { prop: "egg", name: later("Add an egg"), high: 0.085 },
  { prop: "pickles", name: later("Add pickles"), high: 0.055 },
  { prop: "bun-middle", name: later("Add another bun"), high: 0.145 },
  { prop: "lettuce", name: later("Add lettuce"), high: 0.05 },
  { prop: "patty", name: later("Add more meat"), high: 0.155 },
  { prop: "cheese", name: later("Add more cheese"), high: 0.035 },
  { prop: "onion", name: later("Add onion"), high: 0.075 },
  { prop: "mayo", name: later("Add mayo"), high: 0.04 },
  { prop: "patty", name: later("Add more meat"), high: 0.155 },
  { prop: "cheese", name: later("Add more cheese"), high: 0.035 },
  { prop: "tomato", name: later("Add tomato"), high: 0.085 },
  { prop: "onion-rings", name: later("Add onion rings"), high: 0.17 },
  { prop: "bun-top", name: later("Add the top bun"), high: 0.45 },
];
export const PLATE = 0.42;
/** How high it is with so many layers. */
export const highOf = (layers: number) => LAYERS.slice(0, layers).reduce((sum, { high }) => sum + high, PLATE);

/** Where you can bite: eight sides, and on each some places above each other. */
export const [SIDES, ROWS, ROW] = [8, 5, 0.31];
/** The middle of a place, over the floor. */
export const rowAt = (row: number) => PLATE + (row + 0.5) * ROW;
export type Burger = { layers: number; /** A place that is bitten: side * ROWS + row. */ bites: number[] };
/** As three numbers for shared.ts, 14 places in each. */
export const packBurger = ({ layers, bites }: Burger) => [layers, ...[0, 1, 2].map((k) => bites.filter((b) => Math.floor(b / 14) === k).reduce((sum, b) => sum + 2 ** (b % 14), 0))];
export const unpackBurger = ([layers = 1, ...n]: number[]): Burger => ({
  layers: Math.max(1, Math.min(LAYERS.length, Math.floor(layers) || 1)),
  bites: Array.from({ length: SIDES * ROWS }, (_, b) => b).filter((b) => ((n[Math.floor(b / 14)] ?? 0) >> (b % 14)) & 1),
});
const rowsOf = (layers: number) => Math.max(0, Math.min(ROWS, Math.round((highOf(layers) - PLATE) / ROW)));
/** The next place to bite for who stands at a side: at your mouth first, then round it, then beside you. Nothing when it is all gone. */
export function biteAt({ layers, bites }: Burger, side: number): number | undefined {
  for (const turn of [0, 1, -1])
    for (const row of [3, 2, 4, 1, 0]) {
      const place = ((side + turn + SIDES) % SIDES) * ROWS + row;
      if (row < rowsOf(layers) && !bites.includes(place)) return place;
    }
}
/** Which way it falls over: to the side where most is missing, once that is too much. In radians from +z, like a turn. */
export function falls({ layers, bites }: Burger): number | undefined {
  const { x, z } = pull(bites);
  const rows = rowsOf(layers);
  if (Math.hypot(x, z) > rows * 1.7 || bites.length >= rows * SIDES * 0.7) return Math.atan2(x, z);
}
/** How far it leans, which is where it was bitten. */
export function pull(bites: number[]) {
  let [x, z] = [0, 0];
  for (const b of bites) {
    const turn = (Math.floor(b / ROWS) / SIDES) * Math.PI * 2;
    x += Math.sin(turn);
    z += Math.cos(turn);
  }
  return { x, z };
}
