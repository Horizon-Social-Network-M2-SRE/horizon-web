import { randomUUID } from "node:crypto";
import type { NextConfig } from "next";

// One id per build, shared by Next and the browser bundle: the service worker URL and its cache name
// carry it, so each deploy installs a new worker that drops the previous build's files (S5-12).
// Random rather than a git hash, because the Docker build has no git history; CI can pin it with
// HORIZON_BUILD_ID. Stored in process.env so the build's worker processes read the same value.
process.env.HORIZON_BUILD_ID ||= randomUUID();
const buildId = process.env.HORIZON_BUILD_ID;

const nextConfig: NextConfig = {
  // Self-contained server for the Docker image (served on port 3000 behind the gateway).
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  generateBuildId: async () => buildId,
  env: { NEXT_PUBLIC_BUILD_ID: buildId },
  // The service worker (S5-12) must never be served from a cache, or an update would not reach
  // people who installed the app.
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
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
