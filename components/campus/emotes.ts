// What you can do with your body to say something: dances, a clap, a nap. How they go is in dances.ts.
import { later } from "./say";

export const EMOTES = ["SixSeven", "Dance", "Floss", "Griddy", "Dab", "Clap", "Heart", "Laugh", "Facepalm", "Shrug", "PushUps", "Flip", "Sleep", "AsAnAI", "Sup", "Sax"] as const;
export type Emote = (typeof EMOTES)[number];

/** What they are called, the face that goes with them, and for how many seconds: without `long` they go on until you walk away. `aside` is how far they turn away from you, so that you see it. */
export const ABOUT: Record<Emote, { name: string; mood: "plain" | "happy" | "laugh" | "ouch" | "wow" | "sleep"; long?: number; aside?: number }> = {
  SixSeven: { name: later("6 7"), mood: "happy" },
  Dance: { name: later("Dance"), mood: "happy" },
  Floss: { name: later("Floss"), mood: "happy" },
  Griddy: { name: later("Griddy"), mood: "happy" },
  Dab: { name: later("Dab"), mood: "happy", long: 2 },
  Clap: { name: later("Clap"), mood: "happy", long: 3.2 },
  Heart: { name: later("Heart"), mood: "happy", long: 3 },
  Laugh: { name: later("Laugh"), mood: "laugh", long: 3.2 },
  Facepalm: { name: later("Facepalm"), mood: "ouch", long: 2.6 },
  Shrug: { name: later("Shrug"), mood: "plain", long: 1.8 },
  PushUps: { name: later("Push-ups"), mood: "ouch", aside: 1.1 },
  Flip: { name: later("Backflip"), mood: "wow", long: 1.2 },
  Sleep: { name: later("Nap"), mood: "sleep", aside: 1.3 },
  AsAnAI: { name: later("As an AI..."), mood: "plain" },
  Sup: { name: later("What's up"), mood: "plain" },
  Sax: { name: later("Saxophone"), mood: "sleep", aside: 0.5 },
};
export const isEmote = (pose: string): pose is Emote => pose in ABOUT;
