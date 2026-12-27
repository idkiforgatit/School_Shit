import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { NextConfig } from "next";

/** Another word as soon as a model or a picture has changed: see components/campus/file.ts. */
function filesNow() {
  const hash = createHash("sha256");
  for (const folder of ["public/models", "public/textures", "public/sound"]) for (const name of readdirSync(folder).sort()) hash.update(name).update(readFileSync(`${folder}/${name}`));
  return hash.digest("hex").slice(0, 10);
}

/** `npm run site` makes only the pages, as files in out/ for Firebase and Cloudflare. What answers in app/api is .ts and not .tsx, and stays out: there it is cloudflare/worker.ts. */
const site = process.env.npm_lifecycle_event === "site";

const nextConfig: NextConfig = {
  ...(site && { output: "export", pageExtensions: ["tsx"] }),
  devIndicators: false, // its badge covers a button in every corner; errors still show
  cacheComponents: !site, // an export can't have these yet
  partialPrefetching: !site,
  env: { FILES: filesNow(), SERVER: process.env.SERVER ?? (site ? "https://playstudyland.pages.dev" : "") },
  headers: site ? undefined : async () =>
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
