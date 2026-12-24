// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { beforeEach, expect, test, vi, type Mock } from "vitest";

const ORIGIN = "http://localhost:3000";
const source = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");

type Listener = (event: unknown) => void;
type FakeRequest = { url: string; method: string; mode: string; headers: Headers };

/** Cache Storage shared by every worker version loaded in one test, like in a browser profile. */
let stores: Map<string, Map<string, Response>>;
let network: Mock<(request: string | FakeRequest, init?: RequestInit) => Promise<Response>>;
let listeners: Record<string, Listener>;
let claim: Mock<() => Promise<void>>;

const keyOf = (request: string | FakeRequest) => new URL(typeof request === "string" ? request : request.url, ORIGIN).href;
const paths = (name: string) => [...(stores.get(name)?.keys() ?? [])].map((key) => key.replace(ORIGIN, "")).sort();

function cacheNamed(name: string) {
  if (!stores.has(name)) stores.set(name, new Map());
  const store = stores.get(name)!;
  return {
    put: async (request: string | FakeRequest, response: Response) => void store.set(keyOf(request), response),
    add: async (request: string) => void store.set(keyOf(request), await network(request)),
    match: async (request: string | FakeRequest) => store.get(keyOf(request))?.clone(),
  };
}

/** Loads public/sw.js as the browser would for /sw.js?v=<version>. */
function load(version: string) {
  listeners = {};
  runInNewContext(source, {
    self: {
      location: new URL(`/sw.js?v=${version}`, ORIGIN),
      addEventListener: (type: string, listener: Listener) => (listeners[type] = listener),
      skipWaiting: async () => {},
      clients: { claim },
    },
    caches: {
      open: async (name: string) => cacheNamed(name),
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
    },
    fetch: network,
    URL,
    Response,
    Set,
    Promise,
    Error,
  });
}

beforeEach(() => {
  stores = new Map();
  claim = vi.fn(async () => {});
  network = vi.fn(async (request: string | FakeRequest) => new Response(`network ${keyOf(request)}`));
  load("A");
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

/** Runs a lifecycle event (install, activate) to the end. */
async function lifecycle(type: "install" | "activate") {
  let work: Promise<unknown> = Promise.resolve();
  listeners[type]({ waitUntil: (promise: Promise<unknown>) => (work = promise) });
  await work;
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
  expect(stores.size).toBe(0);
});

test("a page that cannot load without the network shows this version's offline page", async () => {
  cacheNamed("horizon-static-A");
  stores.get("horizon-static-A")!.set(`${ORIGIN}/offline`, new Response("offline page A"));
  network.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  const answer = dispatch(request("/feed", { mode: "navigate" }));
  expect(await answer!.then((r) => r.text())).toBe("offline page A");
});

test("build files are cached on first use, then served from the cache", async () => {
  const file = request("/_next/static/chunks/app-1a2b.js");
  await dispatch(file);
  expect(paths("horizon-static-A")).toEqual(["/_next/static/chunks/app-1a2b.js"]);
  network.mockClear();
  expect(await dispatch(file)!.then((r) => r.text())).toBe(`network ${file.url}`);
  expect(network).not.toHaveBeenCalled();
});

test("the cache is named after the build id in the worker's URL", async () => {
  await lifecycle("install");
  load("B");
  await lifecycle("install");
  expect([...stores.keys()]).toEqual(["horizon-static-A", "horizon-static-B"]);
});

test("each install fetches the offline page again, bypassing the HTTP cache", async () => {
  network.mockImplementation(async (req: string | FakeRequest) => new Response(`${keyOf(req)} from build A`));
  await lifecycle("install");
  network.mockImplementation(async (req: string | FakeRequest) => new Response(`${keyOf(req)} from build B`));
  load("B");
  await lifecycle("install");
  expect(network).toHaveBeenCalledWith("/offline", { cache: "no-store" });
  expect(await stores.get("horizon-static-A")!.get(`${ORIGIN}/offline`)!.text()).toBe(`${ORIGIN}/offline from build A`);
  expect(await stores.get("horizon-static-B")!.get(`${ORIGIN}/offline`)!.text()).toBe(`${ORIGIN}/offline from build B`);
});

test("activate deletes older horizon caches, keeps the current one and other apps' caches, then claims", async () => {
  for (const name of ["horizon-static-old", "horizon-static-A", "horizon-static-v1", "someone-else"]) cacheNamed(name);
  await lifecycle("activate");
  expect([...stores.keys()].sort()).toEqual(["horizon-static-A", "someone-else"]);
  expect(claim).toHaveBeenCalledOnce();
});

test("installing stores the offline page with its own files and the logo, nothing else", async () => {
  const html = `<link rel="stylesheet" href="/_next/static/css/app.css"><script src="/_next/static/chunks/main.js"></script>
    <img srcset="/_next/image?url=%2Fbrand%2Fhorizon-logo.png&amp;w=256&amp;q=75 1x" src="/_next/image?url=%2Fbrand%2Fhorizon-logo.png&amp;w=384&amp;q=75">
    <img src="/_next/image?url=%2Fuploads%2Fsomeone.png&amp;w=64&amp;q=75"><a href="/api/feed">x</a>`;
  network.mockImplementation(async (req: string | FakeRequest) => new Response(keyOf(req).endsWith("/offline") ? html : "file"));
  await lifecycle("install");
  expect(paths("horizon-static-A")).toEqual([
    "/_next/image?url=%2Fbrand%2Fhorizon-logo.png&w=256&q=75",
    "/_next/image?url=%2Fbrand%2Fhorizon-logo.png&w=384&q=75",
    "/_next/static/chunks/main.js",
    "/_next/static/css/app.css",
    "/icons/icon-192.png",
    "/icons/icon-512.png",
    "/offline",
  ]);
});
