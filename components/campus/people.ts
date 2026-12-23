export type Look = {
  skin: string;
  hair: string;
  top: string;
  pants: string;
  shoes: string;
  /** Long sleeves and a hood, instead of a T-shirt. */
  hoodie?: boolean;
  style: "short" | "long" | "bun" | "cap";
  cap?: string;
};

/** The outfits "you" can switch between. */
export const OUTFITS: Look[] = [
  { skin: "#e3a77f", hair: "#4b2a20", top: "#f3ead8", pants: "#3d4f7a", shoes: "#e2654f", hoodie: true, style: "short" },
  { skin: "#e3a77f", hair: "#20242e", top: "#e2654f", pants: "#2d3144", shoes: "#f3ead8", style: "cap", cap: "#2f7f86" },
  { skin: "#e3a77f", hair: "#b5522b", top: "#6a55a8", pants: "#33405f", shoes: "#efb13c", hoodie: true, style: "long" },
  { skin: "#e3a77f", hair: "#e6c069", top: "#2f7f86", pants: "#5a3a2c", shoes: "#f3ead8", style: "bun" },
];

// Sample avatars also serve as seats for the first three voice participants.
export const FRIENDS: { name: string; look: Look }[] = [
  { name: "Maya", look: { skin: "#b87650", hair: "#2a1a1c", top: "#5f9f78", pants: "#3d4f7a", shoes: "#f3ead8", style: "long" } },
  { name: "Leo", look: { skin: "#f0c09a", hair: "#c2703a", top: "#4c8fd0", pants: "#33405f", shoes: "#f3ead8", hoodie: true, style: "cap", cap: "#e2654f" } },
  { name: "Noa", look: { skin: "#8a5538", hair: "#1f1719", top: "#ef8fa3", pants: "#2d3144", shoes: "#6a55a8", hoodie: true, style: "bun" } },
];

/** What both rooms get from the app. */
export type RoomProps = {
  look: Look;
  voice: import("./use-voice").Voice;
};
