import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { components } from "@/lib/api/schema";
import { json, mockApi, tooMany } from "@/test/api-mock";
import RequestsPage from "./page";

// The tab lives in the address (?tab=). A small address bar: router.replace changes it, and the
// page re-renders like with Next's router.
const address = vi.hoisted(() => {
  let search = "";
  const listeners = new Set<() => void>();
  return {
    get: () => search,
    set: (next: string) => {
      search = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    replace: vi.fn(),
  };
});
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  return {
    usePathname: () => "/requests",
    useRouter: () => ({
      replace: (url: string, options?: { scroll?: boolean }) => {
        address.replace(url, options);
        address.set(url.includes("?") ? url.slice(url.indexOf("?")) : "");
      },
    }),
    useSearchParams: () => new URLSearchParams(useSyncExternalStore(address.subscribe, address.get)),
  };
});

// The API client keeps a reference to fetch when it is created: the mock must exist first.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  globalThis.fetch = mock;
  return mock;
});

type Page = components["schemas"]["ConnectionsPage"];

// Fixtures typed with the generated schema: a field renamed in the contract breaks these tests.
const fromSara: Page["items"][number] = {
  id: "c1",
  requesterId: "u1",
  addresseeId: "me",
  status: "pending",
  createdAt: "2026-12-12T10:00:00Z",
  user: {
    id: "u1",
    firstName: "Sara",
    lastName: "Ben Ali",
    userType: "student",
    major: "Software Engineering",
    connection: "pending_received",
  },
};
const toLina: Page["items"][number] = {
  id: "c2",
  requesterId: "me",
  addresseeId: "u2",
  status: "pending",
  createdAt: "2026-12-12T09:00:00Z",
  user: {
    id: "u2",
    firstName: "Lina",
    lastName: "Haddad",
    userType: "teacher",
    speciality: "DevOps",
    connection: "pending_sent",
  },
};

beforeEach(() => {
  fetchMock.mockReset();
  address.set("");
  address.replace.mockReset();
});
afterEach(cleanup);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RequestsPage />
    </QueryClientProvider>,
  );
}

const page = (...items: Page["items"]): Page => ({ items, nextCursor: null });

test("lists the requests received, with Accept and Reject for each", async () => {
  const api = mockApi(fetchMock);
  api.next(json(200, page(fromSara)));
  renderPage();
  expect(await screen.findByText("Sara Ben Ali")).toBeTruthy();
  expect(screen.getByText("Student, Software Engineering")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Accept the request of Sara Ben Ali" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Reject the request of Sara Ben Ali" })).toBeTruthy();
  expect(new URL(api.calls()[0].url).searchParams.get("direction")).toBe("received");
});

test("Accept calls the accept route, then the list is read again without the request", async () => {
  const api = mockApi(fetchMock);
  api.next(json(200, page(fromSara)), json(200, { id: "c1", status: "accepted" }), json(200, page()));
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Accept the request of Sara Ben Ali" }));
  expect(await screen.findByText("No request to answer.")).toBeTruthy();
  const post = api.calls()[1];
  expect(post.method).toBe("POST");
  expect(new URL(post.url).pathname).toBe("/api/connections/c1/accept");
});

test("Reject calls the reject route", async () => {
  const api = mockApi(fetchMock);
  api.next(json(200, page(fromSara)), json(200, { id: "c1", status: "rejected" }), json(200, page()));
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Reject the request of Sara Ben Ali" }));
  await waitFor(() => expect(api.calls()).toHaveLength(3));
  expect(new URL(api.calls()[1].url).pathname).toBe("/api/connections/c1/reject");
});

test("a request answered elsewhere (409) just leaves the list", async () => {
  mockApi(fetchMock).next(json(200, page(fromSara)), json(409, { detail: "Request already accepted" }), json(200, page()));
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Accept the request of Sara Ben Ali" }));
  expect(await screen.findByText("No request to answer.")).toBeTruthy();
});

test("a failed answer keeps the request and says so", async () => {
  mockApi(fetchMock).next(json(200, page(fromSara)), json(503, { detail: "Try later" }));
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Accept the request of Sara Ben Ali" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Could not answer");
  expect(screen.getByText("Sara Ben Ali")).toBeTruthy();
});

test("Sent shows the requests waiting, without buttons to answer", async () => {
  const api = mockApi(fetchMock);
  api.next(json(200, page(fromSara)), json(200, page(toLina)));
  renderPage();
  await screen.findByText("Sara Ben Ali");
  fireEvent.click(screen.getByRole("button", { name: "Sent" }));
  expect(await screen.findByText("Lina Haddad")).toBeTruthy();
  expect(screen.getByRole("status").textContent).toContain("Waiting");
  expect(screen.queryByRole("button", { name: /Accept/ })).toBeNull();
  expect(new URL(api.calls()[1].url).searchParams.get("direction")).toBe("sent");
});

test("Try again reloads the list after an error, and an empty list says so", async () => {
  mockApi(fetchMock).next(json(500, { detail: "boom" }), json(200, page()));
  renderPage();
  expect((await screen.findByRole("alert")).textContent).toContain("We could not load this list.");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("No request to answer.")).toBeTruthy();
});

test("Show more asks for the next page with the cursor", async () => {
  const api = mockApi(fetchMock);
  api.next(json(200, { items: [fromSara], nextCursor: "k1" } satisfies Page), json(200, page(toLina)));
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Show more" }));
  expect(await screen.findByText("Lina Haddad")).toBeTruthy();
  expect(new URL(api.calls()[1].url).searchParams.get("cursor")).toBe("k1");
});

// ---------- Connections tab (#54) ----------

const withAmine: Page["items"][number] = {
  id: "c3",
  requesterId: "me",
  addresseeId: "u3",
  status: "accepted",
  createdAt: "2026-12-11T09:00:00Z",
  user: {
    id: "u3",
    firstName: "Amine",
    lastName: "Gharbi",
    userType: "staff",
    adminRole: "Registrar",
    connection: "connected",
  },
};

test("Connections lists the accepted links, without buttons, and puts the tab in the address", async () => {
  const api = mockApi(fetchMock);
  api.next(json(200, page(fromSara)), json(200, page(withAmine)));
  renderPage();
  await screen.findByText("Sara Ben Ali");
  fireEvent.click(screen.getByRole("button", { name: "Connections" }));

  expect(await screen.findByText("Amine Gharbi")).toBeTruthy();
  expect(screen.getByText("Staff, Registrar")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Connections" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.queryByRole("button", { name: /Accept|Reject/ })).toBeNull();
  expect(new URL(api.calls()[1].url).pathname).toBe("/api/connections");
  expect(address.replace).toHaveBeenCalledWith("/requests?tab=connections", { scroll: false });
});

test("?tab=connections opens on the Connections tab", async () => {
  address.set("?tab=connections");
  const api = mockApi(fetchMock);
  api.next(json(200, page(withAmine)));
  renderPage();
  expect(await screen.findByText("Amine Gharbi")).toBeTruthy();
  expect(api.calls()).toHaveLength(1);
  expect(new URL(api.calls()[0].url).pathname).toBe("/api/connections");
});

test("an unknown ?tab= falls back to Received", async () => {
  address.set("?tab=nope");
  const api = mockApi(fetchMock);
  api.next(json(200, page(fromSara)));
  renderPage();
  expect(await screen.findByText("Sara Ben Ali")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Received" }).getAttribute("aria-pressed")).toBe("true");
});

test("no connections yet: says so and links to People", async () => {
  address.set("?tab=connections");
  mockApi(fetchMock).next(json(200, page()));
  renderPage();
  expect(await screen.findByText("No connections yet.")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Find people to connect with" }).getAttribute("href")).toBe("/people");
});

test("Connections pages with Show more", async () => {
  address.set("?tab=connections");
  const api = mockApi(fetchMock);
  api.next(json(200, { items: [withAmine], nextCursor: "k9" } satisfies Page), json(200, page({ ...withAmine, id: "c4", user: { ...withAmine.user, id: "u4", firstName: "Nour" } })));
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Show more" }));
  expect(await screen.findByText("Nour Gharbi")).toBeTruthy();
  expect(new URL(api.calls()[1].url).searchParams.get("cursor")).toBe("k9");
});

test("someone accepted on Received is in Connections without a reload", async () => {
  const api = mockApi(fetchMock);
  const saraConnected = { ...fromSara, status: "accepted" as const, user: { ...fromSara.user, connection: "connected" as const } };
  api.next(
    json(200, page(fromSara)), // Received
    json(200, page()), // Connections, before the accept
  );
  renderPage();
  await screen.findByText("Sara Ben Ali");
  fireEvent.click(screen.getByRole("button", { name: "Connections" }));
  expect(await screen.findByText("No connections yet.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Received" }));
  api.next(json(200, { id: "c1", status: "accepted" }), json(200, page()), json(200, page(saraConnected)));
  fireEvent.click(await screen.findByRole("button", { name: "Accept the request of Sara Ben Ali" }));
  expect(await screen.findByText("No request to answer.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Connections" }));
  expect(await screen.findByText("Sara Ben Ali")).toBeTruthy();
});

test("a 429 is not sent again by itself", async () => {
  const api = mockApi(fetchMock);
  api.next(tooMany("30"));
  renderPage();
  // The error shows at once: with an automatic retry the list would still be loading.
  expect((await screen.findByRole("alert")).textContent).toContain("We could not load this list.");
  expect(api.calls()).toHaveLength(1);
});
