"use client";

import { useEffect } from "react";

/**
 * Registers public/sw.js (installable app and offline page, S5-12), in production builds only: in
 * `next dev` a worker would serve stale build files across reloads.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    // updateViaCache "none": the browser always asks the server for a new sw.js.
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // No worker means no install prompt and no offline page; the app itself works the same.
    });
  }, []);
  return null;
}
