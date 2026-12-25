// What people look like: everything you can choose in the lockers. The model has a part for each (see person.ts and art/person.py).

import { later } from "./say";

export const STYLES = ["short", "spiky", "buzz", "curls", "afro", "long", "wavy", "ponytail", "bun", "braids", "headscarf"] as const;
export const WEARS = ["tee", "hoodie", "sweater", "jersey", "jacket", "overalls"] as const;
export const PRINTS = ["plain", "stripes", "block", "bolt", "smile", "ten", "mfc", "sixseven", "yalla", "error", "penguin", "cat", "stonks", "michael", "blot", "aura", "chic", "monday", "dog", "shark"] as const;
export const LEGS = ["jeans", "joggers", "shorts", "skirt"] as const;
export const FEET = ["sneakers", "hightops", "boots"] as const;
export const HATS = ["none", "cap", "beanie", "bucket", "kippah", "headphones", "crown", "burger", "cone", "duck", "propeller", "frog", "bluehead", "raccoon", "loaf", "tv", "lights", "plunger"] as const;
export const GLASSES = ["none", "round", "square", "sun", "pixel", "heart", "googly"] as const;
export const EXTRAS = ["none", "backpack", "scarf", "cape", "chain", "wings", "ring", "sax", "chocolate", "croissant", "bigburger"] as const;
/** The cat from the secret tunnel, see pet.ts: you can only choose one once you have found it. */
export const PETS = ["none", "ginger", "tuxedo", "snow"] as const;
export const FACES = ["plain", "freckles", "rosy", "plaster", "moustache", "whiskers"] as const;
/** The jokes. The lockers show them first, and the newest before the others. */
export const MEMES: readonly unknown[] = ["bluehead", "raccoon", "loaf", "tv", "lights", "plunger", "googly", "sax", "chocolate", "croissant", "bigburger", "aura", "chic", "monday", "dog", "shark", "mfc", "sixseven", "yalla", "error", "penguin", "cat", "stonks", "michael", "blot", "burger", "cone", "duck", "propeller", "frog", "pixel", "heart", "chain", "wings", "ring", "moustache", "whiskers"];
/** These come in their own colours. */
export const COLORED: readonly unknown[] = ["burger", "cone", "duck", "frog", "bluehead", "raccoon", "loaf", "tv", "lights", "plunger", "chain", "ring", "sax", "chocolate", "croissant", "bigburger"];
/** These go over the whole head: no hair, no glasses, and a face of their own. */
export const COVERS: readonly unknown[] = ["bluehead", "tv"];
/** Short to tall, and slim to broad. */
export const SIZES = [0, 1, 2] as const;

type Of<L extends readonly unknown[]> = L[number];
export type Look = {
  skin: string;
  eyes: string;
  face: Of<typeof FACES>;
  hair: string;
  style: Of<typeof STYLES>;
  wear: Of<typeof WEARS>;
  top: string;
  print: Of<typeof PRINTS>;
  /** The colour of the print, and of what an outfit has a second colour for. */
  second: string;
  legs: Of<typeof LEGS>;
  pants: string;
  feet: Of<typeof FEET>;
  shoes: string;
  hat: Of<typeof HATS>;
  hatColor: string;
  glasses: Of<typeof GLASSES>;
  extra: Of<typeof EXTRAS>;
  extraColor: string;
  pet: Of<typeof PETS>;
  tall: Of<typeof SIZES>;
  wide: Of<typeof SIZES>;
};

/** Light to dark, and one that nobody was born with. */
export const SKINS = ["#f6d3b8", "#f0c09a", "#e3a77f", "#cf8f63", "#b87650", "#9a6240", "#8a5538", "#74462f", "#5c3726", "#4c8fd0"];
export const HAIRS = ["#1f1719", "#2a1a1c", "#4b2a20", "#7a4a2b", "#b5522b", "#c2703a", "#e6c069", "#d9d2c5", "#c8455f", "#2f7f86", "#6a55a8"];
export const EYES = ["#5b3622", "#8a5a2b", "#5d7a45", "#3f7f94", "#5b6b80"];
export const CLOTHES = ["#efb13c", "#e2654f", "#b8344a", "#ef8fa3", "#6a55a8", "#4c8fd0", "#33405f", "#2f7f86", "#5f9f78", "#3f5a48", "#8a5a3c", "#f3ead8", "#9aa0a8", "#24262e"];

const BASE: Look = {
  skin: "#e3a77f", eyes: "#5b3622", face: "plain", hair: "#4b2a20", style: "short", wear: "hoodie", top: "#efb13c", print: "plain", second: "#f3ead8", legs: "jeans", pants: "#33405f",
  feet: "sneakers", shoes: "#e2654f", hat: "none", hatColor: "#e2654f", glasses: "none", extra: "none", extraColor: "#2f7f86", pet: "none", tall: 1, wide: 1,
};

/** What you can start from. */
export const OUTFITS: Look[] = [
  BASE,
  { ...BASE, hair: "#1f1719", style: "curls", wear: "jacket", top: "#b8344a", legs: "joggers", pants: "#24262e", feet: "hightops", shoes: "#f3ead8", hat: "headphones", hatColor: "#2f7f86" },
  { ...BASE, hair: "#b5522b", style: "wavy", face: "freckles", eyes: "#5d7a45", wear: "overalls", top: "#f3ead8", print: "stripes", second: "#4c8fd0", pants: "#4c8fd0", shoes: "#efb13c" },
  { ...BASE, hair: "#e6c069", style: "ponytail", eyes: "#3f7f94", wear: "jersey", top: "#2f7f86", print: "ten", legs: "shorts", pants: "#24262e", feet: "hightops", shoes: "#e2654f", tall: 2 },
  { ...BASE, wear: "tee", top: "#b8344a", print: "mfc", pants: "#24262e", shoes: "#f3ead8", hat: "burger" },
  { ...BASE, wear: "jersey", top: "#6a55a8", print: "sixseven", second: "#efb13c", legs: "shorts", pants: "#24262e", feet: "hightops", shoes: "#efb13c", glasses: "pixel" },
  { ...BASE, wear: "tee", top: "#ef8fa3", print: "stripes", legs: "shorts", pants: "#2f7f86", shoes: "#f3ead8", hat: "duck", glasses: "heart", extra: "ring" },
  { ...BASE, wear: "overalls", top: "#f3ead8", print: "stripes", second: "#5f9f78", pants: "#3f5a48", hat: "frog" },
  { ...BASE, top: "#24262e", print: "error", legs: "joggers", pants: "#24262e", feet: "boots", shoes: "#8a5a3c", hat: "cone" },
  { ...BASE, wear: "sweater", top: "#4c8fd0", legs: "joggers", pants: "#4c8fd0", shoes: "#33405f", hat: "bluehead" },
  { ...BASE, wear: "tee", top: "#f3ead8", print: "chic", second: "#b8344a", legs: "jeans", pants: "#8a5a3c", shoes: "#b8344a", hat: "loaf", glasses: "sun", extra: "croissant" },
  { ...BASE, top: "#9aa0a8", print: "monday", second: "#24262e", legs: "joggers", pants: "#24262e", feet: "hightops", shoes: "#b8344a", hat: "raccoon", extra: "chocolate" },
];

const UNDER = ["style", "hair", "face", "eyes", "glasses"] as const;
/** A look with a change. What covers the whole head comes off for something that would be under it. */
export const changed = (look: Look, part: Partial<Look>): Look => ({ ...look, ...(COVERS.includes(look.hat) && UNDER.some((key) => key in part) ? { hat: "none" } : {}), ...part });

/** They are played by the computer until real friends come and take their place. */
export const FRIENDS: { name: string; look: Look }[] = [
  { name: later("Maya"), look: { ...BASE, skin: "#b87650", hair: "#2a1a1c", style: "long", wear: "sweater", top: "#5f9f78", print: "stripes", second: "#f3ead8", shoes: "#f3ead8", glasses: "round" } },
  { name: later("Leo"), look: { ...BASE, skin: "#f0c09a", hair: "#c2703a", face: "freckles", eyes: "#3f7f94", wear: "hoodie", top: "#4c8fd0", print: "bolt", second: "#efb13c", shoes: "#f3ead8", hat: "cap", hatColor: "#e2654f", tall: 2 } },
  { name: later("Noa"), look: { ...BASE, skin: "#8a5538", hair: "#1f1719", style: "bun", wear: "jacket", top: "#ef8fa3", second: "#f3ead8", legs: "skirt", pants: "#24262e", feet: "boots", shoes: "#6a55a8", tall: 0, extra: "backpack", extraColor: "#6a55a8" } },
];

/** Which friend flies against you. */
export const RIVAL = 1;

const COLOR = /^#[0-9a-f]{6}$/;
const LISTS: Partial<Record<keyof Look, readonly unknown[]>> = { style: STYLES, wear: WEARS, print: PRINTS, legs: LEGS, feet: FEET, hat: HATS, glasses: GLASSES, extra: EXTRAS, face: FACES, pet: PETS, tall: SIZES, wide: SIZES };

/** A look from somebody else or from last time: what isn't one of the choices becomes the first outfit's. */
export function readLook(from: unknown): Look {
  const all = (typeof from === "object" && from ? from : {}) as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(BASE).map(([key, usual]) => {
      const value = all[key];
      const fine = LISTS[key as keyof Look]?.includes(value) ?? (typeof value === "string" && COLOR.test(value));
      return [key, fine ? value : usual];
    }),
  ) as Look;
}
