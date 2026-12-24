"use client";

import { useEffect } from "react";

/**
 * The worker's URL for one build. A new build id is a new URL, so the browser installs a new worker,
 * which caches under a new name and deletes the previous build's cache (public/sw.js).
 */
export function serviceWorkerUrl(buildId: string): string {
  return `/sw.js?v=${encodeURIComponent(buildId)}`;
}

/**
 * Registers public/sw.js (installable app and offline page, S5-12), in production builds only: in
 * `next dev` a worker would serve stale build files across reloads.
 */
export function ServiceWorker() {
  useEffect(() => {
    // Set by next.config.ts at build time, the same id Next uses for this build.
    const buildId = process.env.NEXT_PUBLIC_BUILD_ID;
    if (process.env.NODE_ENV !== "production" || !buildId || !("serviceWorker" in navigator)) return;
    // updateViaCache "none": the browser always asks the server for sw.js, never its HTTP cache.
    navigator.serviceWorker.register(serviceWorkerUrl(buildId), { scope: "/", updateViaCache: "none" }).catch(() => {
      // No worker means no install prompt and no offline page; the app itself works the same.
    });
  }, []);
  return null;
}
