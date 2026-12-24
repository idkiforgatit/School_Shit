import type { MetadataRoute } from "next";

/** For who puts it on their home screen: there it fills the screen, on an iPhone too. No `start_url`, so it opens the room it was added from. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Recess",
    short_name: "Recess",
    display: "fullscreen",
    orientation: "landscape",
    background_color: "#4a2536",
    theme_color: "#4a2536",
    icons: [{ src: "/icon.png", sizes: "512x512", type: "image/png" }],
  };
}
