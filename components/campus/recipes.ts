// What there is to bake and to eat, and how long it takes in the oven. No 3D in here: that is in food.ts and kitchen.ts.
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
  { prop: "burger", name: later("Burger"), crumb: "#e9c98a", sound: "soft" },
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
