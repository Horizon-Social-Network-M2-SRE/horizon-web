import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Activity } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "@/lib/api/client";
import { clearSession, login } from "@/lib/auth";
import { withSession } from "@/lib/session";
import { json, mockApi } from "@/test/api-mock";
import { SessionGate } from "./session-gate";

// The API client keeps a reference to fetch when it is created: the mock must exist first.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  globalThis.fetch = mock;
  return mock;
});

// One router object, as in Next.js: effects that depend on it do not run again on each render.
const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

let queryClient = new QueryClient();

// A block body: mockReset() returns the mock, and a function returned from beforeEach runs as a cleanup.
beforeEach(() => {
  queryClient = new QueryClient();
  fetchMock.mockReset();
  router.replace.mockReset();
  clearSession();
});
afterEach(cleanup);

test("a 401 that the refresh cannot fix sends the signed-in page to /login", async () => {
  const calls = mockApi(fetchMock);
  calls.next(
    // The gate restores the session on load.
    json(200, { access_token: "token-1", token_type: "bearer", expires_in: 900 }),
    // Then a page's request is refused, and so is the refresh (the session was ended elsewhere).
    json(401, { detail: "Invalid token" }),
    json(401, { detail: "No refresh token" }),
  );
  render(
    <QueryClientProvider client={queryClient}>
      <SessionGate>
        <p>Signed-in page</p>
      </SessionGate>
    </QueryClientProvider>,
  );
  expect(await screen.findByText("Signed-in page")).toBeTruthy();

  queryClient.setQueryData(["feed"], "posts of this account");
  await withSession((headers) => api.GET("/users/me", { headers }));

  expect(router.replace).toHaveBeenCalledWith("/login");
  // Nothing of this account is left for the next one to sign in on this tab.
  expect(queryClient.getQueryData(["feed"])).toBeUndefined();
  expect(calls.calls().map((r) => new URL(r.url).pathname)).toEqual([
    "/api/auth/refresh",
    "/api/users/me",
    "/api/auth/refresh",
  ]);
});

const renderGate = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <SessionGate>
        <p>Signed-in page</p>
      </SessionGate>
    </QueryClientProvider>,
  );

test("at startup, a refused refresh (401) goes to /login", async () => {
  mockApi(fetchMock).next(json(401, { detail: "Invalid refresh token" }));
  renderGate();

  await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
  expect(screen.queryByRole("alert")).toBeNull();
});

test.each([
  ["a 503", () => Promise.resolve(json(503, { detail: "Sessions store unavailable" }))],
  ["no answer (network)", () => Promise.reject(new TypeError("Failed to fetch"))],
])("at startup, %s on the refresh shows Try again, not /login", async (_, outage) => {
  fetchMock.mockImplementationOnce(outage);
  renderGate();

  expect((await screen.findByRole("alert")).textContent).toContain("Horizon is not available right now.");
  expect(screen.queryByText("Signed-in page")).toBeNull();

  fetchMock.mockResolvedValueOnce(json(200, { access_token: "token-1", token_type: "bearer", expires_in: 900 }));
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(await screen.findByText("Signed-in page")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(router.replace).not.toHaveBeenCalled();
});

test("the outage screen is gone when the layout is shown again after signing in (#38)", async () => {
  // Next keeps the signed-in layout hidden (React Activity), state included, while on /login.
  const layout = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>
      <QueryClientProvider client={queryClient}>
        <SessionGate>
          <p>Signed-in page</p>
        </SessionGate>
      </QueryClientProvider>
    </Activity>
  );
  mockApi(fetchMock).next(
    json(503, { detail: "Sessions store unavailable" }),
    json(200, { access_token: "token-1", token_type: "bearer", expires_in: 900 }),
  );
  const { rerender } = render(layout("visible"));
  await screen.findByRole("alert");

  rerender(layout("hidden"));
  await login("sara.demo@horizon.example", "Demo-pass-123");
  rerender(layout("visible"));

  expect(await screen.findByText("Signed-in page")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});
