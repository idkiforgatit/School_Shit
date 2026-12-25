import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { NextConfig } from "next";

/** Another word as soon as a model or a picture has changed: see components/campus/file.ts. */
function filesNow() {
  const hash = createHash("sha256");
  for (const folder of ["public/models", "public/textures", "public/sound"]) for (const name of readdirSync(folder).sort()) hash.update(name).update(readFileSync(`${folder}/${name}`));
  return hash.digest("hex").slice(0, 10);
}

const nextConfig: NextConfig = {
  devIndicators: false, // its badge covers a button in every corner; errors still show
  cacheComponents: true,
  partialPrefetching: true,
  env: { FILES: filesNow() },
  headers: async () =>
    process.env.NODE_ENV === "production"
      ? ["/models/:name", "/textures/:name", "/sound/:name"].map((source) => ({ source, has: [{ type: "query" as const, key: "v" }], headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }))
      : [],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
