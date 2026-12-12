import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { components } from "@/lib/api/schema";
import { json, mockApi } from "@/test/api-mock";
import RequestsPage from "./page";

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
