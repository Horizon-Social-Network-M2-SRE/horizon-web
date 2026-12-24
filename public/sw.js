// Horizon service worker (S5-12): makes the app installable and shows /offline when a page cannot
// load. Deliberately small. It caches only build files (their names change with every build), the
// brand images and the offline page. It never touches the API (/api), the live feed socket (/ws),
// RSC data, pages, or any request that carries a token: those always go to the network, so nothing
// personal is ever stored here. Registered in production builds only (src/app/service-worker.tsx).

const CACHE = "horizon-static-v1";
const OFFLINE_URL = "/offline";
const ICONS = ["/icons/icon-192.png", "/icons/icon-512.png"];

/** Files that are the same for everyone and never change under the same URL. */
function isStaticAsset(url) {
  if (url.pathname.startsWith("/_next/static/")) return true;
  if (url.pathname.startsWith("/icons/") || url.pathname.startsWith("/brand/")) return true;
  // The logo goes through the image optimizer: brand images only, never any other picture.
  return url.pathname === "/_next/image" && (url.searchParams.get("url") || "").startsWith("/brand/");
}

/** Requests this worker leaves to the browser as if it did not exist. */
function isLeftAlone(request, url) {
  return (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname === "/api" ||
    url.pathname.startsWith("/api/") ||
    url.pathname === "/ws" ||
    url.pathname.startsWith("/ws/") ||
    request.headers.has("authorization") ||
    // RSC data of a page (the feed, a profile): personal, like the page itself.
    request.headers.has("rsc") ||
    url.searchParams.has("_rsc")
  );
}

/** The offline page's own CSS, scripts and logo, read from its HTML so it renders with no network. */
function assetsIn(html) {
  const found = new Set();
  for (const match of html.matchAll(/\/_next\/(?:static\/|image\?)[^"'\s)\\]+/g)) {
    const url = new URL(match[0].replaceAll("&amp;", "&"), self.location.origin);
    if (isStaticAsset(url)) found.add(url.pathname + url.search);
  }
  return [...found];
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const response = await fetch(OFFLINE_URL, { cache: "no-store" });
      if (!response.ok) throw new Error(`Offline page answered ${response.status}`);
      const html = await response.clone().text();
      await cache.put(OFFLINE_URL, response);
      // One missing file must not block the install: the page still opens without it.
      await Promise.allSettled([...ICONS, ...assetsIn(html)].map((url) => cache.add(url)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("horizon-") && key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (isLeftAlone(request, url)) return;

  if (request.mode === "navigate") {
    // Pages are never cached: the network, or the offline page when there is no network.
    event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error()));
    return;
  }

  if (isStaticAsset(url)) event.respondWith(cacheFirst(request));
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  // Same origin only (anything else is left alone above), so an ok answer is this app's own file.
  if (response.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}
