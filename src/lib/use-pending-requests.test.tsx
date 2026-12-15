import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { components } from "@/lib/api/schema";
import { json } from "@/test/api-mock";
import { clearSession, login, subscribeSession } from "./auth";
import { usePendingRequestsBadge } from "./use-pending-requests";

// The API client keeps a reference to fetch when it is created: the mock must exist first.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  globalThis.fetch = mock;
  return mock;
});

type Page = components["schemas"]["ConnectionsPage"];
const request = (id: string): Page["items"][number] => ({
  id,
  requesterId: `u${id}`,
  addresseeId: "me",
  status: "pending",
  createdAt: "2026-12-15T10:00:00Z",
  user: { id: `u${id}`, firstName: "Sara", lastName: id, userType: "student", major: "SRE", connection: "pending_received" },
});
const page = (count: number, nextCursor: string | null = null): Page => ({
  items: Array.from({ length: count }, (_, i) => request(String(i))),
  nextCursor,
});

/** The fake API: sign-in, and the received requests answered by `requests()`. */
function server(requests: () => Response) {
  fetchMock.mockImplementation(async (input) => {
    const req = input as Request;
    const path = new URL(req.url).pathname;
    if (path === "/api/auth/login") return json(200, { access_token: "t", token_type: "bearer", expires_in: 900 });
    if (path === "/api/connections/requests") return requests();
    return json(500, { detail: `not mocked: ${path}` });
  });
}

const signIn = () => act(() => login("sara@horizon-university.tn", "password-1"));
const requestsCalls = () =>
  fetchMock.mock.calls.map((call) => new URL((call[0] as Request).url)).filter((url) => url.pathname.endsWith("/connections/requests"));

let client: QueryClient;
function Probe() {
  return <p data-testid="badge">{usePendingRequestsBadge() ?? "none"}</p>;
}
function renderProbe() {
  client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>,
  );
}
const badge = () => screen.getByTestId("badge").textContent;

beforeEach(() => {
  fetchMock.mockReset();
  clearSession();
});
afterEach(() => {
  cleanup();
  clearSession();
});

test("signed out: no badge and no request", async () => {
  server(() => json(200, page(3)));
  renderProbe();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(badge()).toBe("none");
  expect(requestsCalls()).toHaveLength(0);
});

test("once signed in, the received requests are counted (one page of 50)", async () => {
  server(() => json(200, page(3)));
  renderProbe();
  await signIn();
  await waitFor(() => expect(badge()).toBe("3"));
  const url = requestsCalls()[0];
  expect(url.searchParams.get("direction")).toBe("received");
  expect(url.searchParams.get("limit")).toBe("50");
});

test("more than one page shows 50+", async () => {
  server(() => json(200, page(50, "6b0b8e4c90f036645dc31e47")));
  renderProbe();
  await signIn();
  await waitFor(() => expect(badge()).toBe("50+"));
});

test("no badge at 0", async () => {
  server(() => json(200, page(0)));
  renderProbe();
  await signIn();
  await waitFor(() => expect(requestsCalls()).toHaveLength(1));
  expect(badge()).toBe("none");
});

test("a failed count shows no badge, and is not retried at once", async () => {
  server(() => json(503, { detail: "Session check unavailable, try again shortly" }));
  renderProbe();
  await signIn();
  await waitFor(() => expect(requestsCalls()).toHaveLength(1));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(badge()).toBe("none");
  expect(requestsCalls()).toHaveLength(1);
});

test("answering a request (the ['connections'] key) reads the count again", async () => {
  let waiting = 2;
  server(() => json(200, page(waiting)));
  function Answer() {
    const queryClient = useQueryClient();
    return (
      <button type="button" onClick={() => queryClient.invalidateQueries({ queryKey: ["connections"] })}>
        answered
      </button>
    );
  }
  client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <Probe />
      <Answer />
    </QueryClientProvider>,
  );
  await signIn();
  await waitFor(() => expect(badge()).toBe("2"));
  waiting = 1;
  act(() => screen.getByRole("button", { name: "answered" }).click());
  await waitFor(() => expect(badge()).toBe("1"));
});

test("signing out hides the badge", async () => {
  server(() => json(200, page(4)));
  renderProbe();
  await signIn();
  await waitFor(() => expect(badge()).toBe("4"));
  act(() => clearSession());
  expect(badge()).toBe("none");
});

test("subscribeSession hears signing in and out, and stops after unsubscribe", async () => {
  server(() => json(200, page(0)));
  const heard = vi.fn();
  const stop = subscribeSession(heard);
  await login("sara@horizon-university.tn", "password-1");
  clearSession();
  clearSession(); // already signed out: no change, nothing heard
  stop();
  await login("sara@horizon-university.tn", "password-1");
  expect(heard).toHaveBeenCalledTimes(2);
});
