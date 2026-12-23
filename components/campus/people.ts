export type Look = {
  skin: string;
  hair: string;
  top: string;
  pants: string;
  style: "short" | "long" | "bun" | "cap";
  cap?: string;
};

/** The outfits "you" can switch between. */
export const OUTFITS: Look[] = [
  { skin: "#e3a77f", hair: "#4b2a20", top: "#f3ead8", pants: "#3d4f7a", style: "short" },
  { skin: "#e3a77f", hair: "#20242e", top: "#e2654f", pants: "#2d3144", style: "cap", cap: "#2f7f86" },
  { skin: "#e3a77f", hair: "#b5522b", top: "#6a55a8", pants: "#33405f", style: "long" },
  { skin: "#e3a77f", hair: "#e6c069", top: "#2f7f86", pants: "#5a3a2c", style: "bun" },
];

// Sample friends until real people can join by voice.
export const FRIENDS: { name: string; look: Look }[] = [
  { name: "Maya", look: { skin: "#b87650", hair: "#2a1a1c", top: "#efb13c", pants: "#3d4f7a", style: "long" } },
  { name: "Leo", look: { skin: "#f0c09a", hair: "#c2703a", top: "#4c8fd0", pants: "#33405f", style: "cap", cap: "#e2654f" } },
  { name: "Noa", look: { skin: "#8a5538", hair: "#1f1719", top: "#ef8fa3", pants: "#2d3144", style: "bun" } },
];

/** What both rooms get from the app. */
export type RoomProps = {
  look: Look;
  muted: boolean;
  onToggleMute: () => void;
};
