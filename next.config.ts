import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false, // its badge covers a button in every corner; errors still show
  cacheComponents: true,
  partialPrefetching: true,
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
