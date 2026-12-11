import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "@/lib/api/client";
import { clearSession } from "@/lib/auth";
import { withSession } from "@/lib/session";
import { json, mockApi } from "@/test/api-mock";
import { SessionGate } from "./session-gate";

// The API client keeps a reference to fetch when it is created: the mock must exist first.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  globalThis.fetch = mock;
  return mock;
});

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

// A block body: mockReset() returns the mock, and a function returned from beforeEach runs as a cleanup.
beforeEach(() => {
  fetchMock.mockReset();
  replace.mockReset();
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
    <SessionGate>
      <p>Signed-in page</p>
    </SessionGate>,
  );
  expect(await screen.findByText("Signed-in page")).toBeTruthy();

  await withSession((headers) => api.GET("/users/me", { headers }));

  expect(replace).toHaveBeenCalledWith("/login");
  expect(calls.calls().map((r) => new URL(r.url).pathname)).toEqual([
    "/api/auth/refresh",
    "/api/users/me",
    "/api/auth/refresh",
  ]);
});
