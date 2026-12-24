// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { beforeEach, expect, test, vi, type Mock } from "vitest";

const ORIGIN = "http://localhost:3000";
const source = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");

type Listener = (event: unknown) => void;
type FakeRequest = { url: string; method: string; mode: string; headers: Headers };

let listeners: Record<string, Listener>;
let store: Map<string, Response>;
let network: Mock<(request: string | FakeRequest) => Promise<Response>>;

const keyOf = (request: string | FakeRequest) => new URL(typeof request === "string" ? request : request.url, ORIGIN).href;

/** Loads public/sw.js with a fake `self`, Cache Storage and network, as a browser would run it. */
beforeEach(() => {
  listeners = {};
  store = new Map();
  network = vi.fn(async (request: string | FakeRequest) => new Response(`network ${keyOf(request)}`));
  const cache = {
    put: async (request: string | FakeRequest, response: Response) => void store.set(keyOf(request), response),
    add: async (request: string) => void store.set(keyOf(request), await network(request)),
  };
  runInNewContext(source, {
    self: {
      location: new URL(ORIGIN),
      addEventListener: (type: string, listener: Listener) => (listeners[type] = listener),
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
    caches: {
      open: async () => cache,
      match: async (request: string | FakeRequest) => store.get(keyOf(request))?.clone(),
      keys: async () => [],
      delete: async () => true,
    },
    fetch: network,
    URL,
    Response,
    Set,
    Promise,
    Error,
  });
});

function request(path: string, { mode = "cors", method = "GET", headers = {} } = {}): FakeRequest {
  return { url: new URL(path, ORIGIN).href, method, mode, headers: new Headers(headers) };
}

/** Sends one fetch event; returns the promise passed to respondWith, or null if left to the network. */
function dispatch(req: FakeRequest): Promise<Response> | null {
  let answer: Promise<Response> | null = null;
  listeners.fetch({ request: req, respondWith: (response: Promise<Response>) => (answer = response) });
  return answer;
}

test("never handles the API, the live feed socket, RSC data, tokens or writes", () => {
  for (const req of [
    request("/api/feed?limit=20"),
    request("/api/auth/refresh", { method: "POST" }),
    request("/api/auth/google/start", { mode: "navigate" }),
    request("/ws"),
    request("/feed?_rsc=abc"),
    request("/feed", { headers: { RSC: "1" } }),
    request("/_next/static/chunks/app.js", { headers: { Authorization: "Bearer secret" } }),
    request("https://accounts.google.com/o/oauth2/v2/auth"),
  ]) {
    expect(dispatch(req), req.url).toBeNull();
  }
});

test("pages go to the network and are never stored", async () => {
  const answer = dispatch(request("/feed", { mode: "navigate" }));
  expect(await answer!.then((r) => r.text())).toBe(`network ${ORIGIN}/feed`);
  expect(store.size).toBe(0);
});

test("a page that cannot load without the network shows the offline page", async () => {
  store.set(`${ORIGIN}/offline`, new Response("offline page"));
  network.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  const answer = dispatch(request("/feed", { mode: "navigate" }));
  expect(await answer!.then((r) => r.text())).toBe("offline page");
});

test("build files are cached on first use, then served from the cache", async () => {
  const file = request("/_next/static/chunks/app-1a2b.js");
  await dispatch(file);
  expect(store.has(file.url)).toBe(true);
  network.mockClear();
  expect(await dispatch(file)!.then((r) => r.text())).toBe(`network ${file.url}`);
  expect(network).not.toHaveBeenCalled();
});

test("installing stores the offline page with its own files and the logo, nothing else", async () => {
  const html = `<link rel="stylesheet" href="/_next/static/css/app.css"><script src="/_next/static/chunks/main.js"></script>
    <img srcset="/_next/image?url=%2Fbrand%2Fhorizon-logo.png&amp;w=256&amp;q=75 1x" src="/_next/image?url=%2Fbrand%2Fhorizon-logo.png&amp;w=384&amp;q=75">
    <img src="/_next/image?url=%2Fuploads%2Fsomeone.png&amp;w=64&amp;q=75"><a href="/api/feed">x</a>`;
  network.mockImplementation(async (req: string | FakeRequest) => new Response(keyOf(req).endsWith("/offline") ? html : "file"));
  let installing: Promise<unknown> = Promise.resolve();
  listeners.install({ waitUntil: (work: Promise<unknown>) => (installing = work) });
  await installing;
  expect([...store.keys()].map((key) => key.replace(ORIGIN, "")).sort()).toEqual([
    "/_next/image?url=%2Fbrand%2Fhorizon-logo.png&w=256&q=75",
    "/_next/image?url=%2Fbrand%2Fhorizon-logo.png&w=384&q=75",
    "/_next/static/chunks/main.js",
    "/_next/static/css/app.css",
    "/icons/icon-192.png",
    "/icons/icon-512.png",
    "/offline",
  ]);
});
