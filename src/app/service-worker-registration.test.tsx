import { render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ServiceWorker, serviceWorkerUrl } from "./service-worker";

const register = vi.fn(async () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  register.mockClear();
});

function withServiceWorkers() {
  vi.stubGlobal("navigator", { ...navigator, serviceWorker: { register } });
}

test("the worker URL carries the build id", () => {
  expect(serviceWorkerUrl("2f9c1e7a-build")).toBe("/sw.js?v=2f9c1e7a-build");
  expect(serviceWorkerUrl("a b&c")).toBe("/sw.js?v=a%20b%26c");
});

test("a production build registers /sw.js with its build id, for the whole site", () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_BUILD_ID", "build-123");
  withServiceWorkers();
  render(<ServiceWorker />);
  expect(register).toHaveBeenCalledWith("/sw.js?v=build-123", { scope: "/", updateViaCache: "none" });
});

test("nothing is registered outside production builds", () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_BUILD_ID", "build-123");
  withServiceWorkers();
  render(<ServiceWorker />);
  expect(register).not.toHaveBeenCalled();
});
