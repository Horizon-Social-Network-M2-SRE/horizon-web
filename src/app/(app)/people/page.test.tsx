import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { components } from "@/lib/api/schema";
import { json, mockApi } from "@/test/api-mock";
import PeoplePage from "./page";

// The API client keeps a reference to fetch when it is created: the mock must exist first.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  globalThis.fetch = mock;
  return mock;
});

type Page = components["schemas"]["SearchPage"];

// Fixtures typed with the generated schema: a field renamed in the contract breaks these tests.
const sara: Page["items"][number] = {
  id: "u1",
  firstName: "Sara",
  lastName: "Ben Ali",
  userType: "student",
  major: "Software Engineering",
  connection: "none",
};
const lina: Page["items"][number] = {
  id: "u2",
  firstName: "Lina",
  lastName: "Haddad",
  userType: "teacher",
  speciality: "DevOps",
  connection: "pending_sent",
};
const omar: Page["items"][number] = {
  id: "u3",
  firstName: "Omar",
  lastName: "Trabelsi",
  userType: "staff",
  adminRole: "Registrar's office",
  connection: "connected",
};

beforeEach(() => {
  fetchMock.mockReset();
});
afterEach(cleanup);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PeoplePage />
    </QueryClientProvider>,
  );
}

function search(text: string) {
  fireEvent.change(screen.getByLabelText("Search people by name"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
}

test("asks for a search before calling the API", () => {
  const api = mockApi(fetchMock);
  renderPage();
  expect(screen.getByText("Find people at your school.")).toBeTruthy();
  expect(api.calls()).toHaveLength(0);
});

test("searches by the typed name and shows each result with its type detail and link state", async () => {
  const api = mockApi(fetchMock);
  api.next(json(200, { items: [sara, lina, omar], nextCursor: null } satisfies Page));
  renderPage();
  search("  sa ");

  expect(await screen.findByText("Sara Ben Ali")).toBeTruthy();
  expect(new URL(api.calls()[0].url).searchParams.get("q")).toBe("sa");
  expect(screen.getByText("Student, Software Engineering")).toBeTruthy();
  expect(screen.getByText("Teacher, DevOps")).toBeTruthy();
  expect(screen.getByText("Staff, Registrar's office")).toBeTruthy();
  // pending_sent and connected are buttons that cannot be pressed (aria-disabled), so focus is kept.
  const inactive = screen
    .getAllByRole("button")
    .filter((button) => button.getAttribute("aria-disabled") === "true");
  expect(inactive.map((button) => button.textContent?.trim())).toEqual([
    "Request sent to Lina Haddad",
    "Connected with Omar Trabelsi",
  ]);
  expect(screen.getByRole("button", { name: "Connect with Sara Ben Ali" })).toBeTruthy();
});

test("Connect sends the request and the row shows Request sent", async () => {
  const api = mockApi(fetchMock);
  api.next(json(200, { items: [sara], nextCursor: null } satisfies Page), json(201, { id: "c1" }));
  renderPage();
  search("sa");
  fireEvent.click(await screen.findByRole("button", { name: "Connect with Sara Ben Ali" }));
  expect(await screen.findByRole("button", { name: /^Request sent to Sara Ben Ali/ })).toBeTruthy();
  const post = api.calls()[1];
  expect(post.method).toBe("POST");
  expect(new URL(post.url).pathname).toBe("/api/connections");
  expect(await post.clone().json()).toEqual({ userId: "u1" });
});

test("a 409 reads the search again: the request was already sent", async () => {
  const api = mockApi(fetchMock);
  api.next(
    json(200, { items: [sara], nextCursor: null } satisfies Page),
    json(409, { detail: "Connection request already sent" }),
    json(200, { items: [{ ...sara, connection: "pending_sent" }], nextCursor: null } satisfies Page),
  );
  renderPage();
  search("sa");
  fireEvent.click(await screen.findByRole("button", { name: "Connect with Sara Ben Ali" }));
  expect(await screen.findByRole("button", { name: /^Request sent to Sara Ben Ali/ })).toBeTruthy();
  expect(api.calls()).toHaveLength(3);
});

test("a 409 on someone who asked first shows Answer, not Request sent", async () => {
  mockApi(fetchMock).next(
    json(200, { items: [sara], nextCursor: null } satisfies Page),
    json(409, { detail: "This person already asked to connect with you: answer their request" }),
    json(200, { items: [{ ...sara, connection: "pending_received" }], nextCursor: null } satisfies Page),
  );
  renderPage();
  search("sa");
  fireEvent.click(await screen.findByRole("button", { name: "Connect with Sara Ben Ali" }));
  const answer = await screen.findByRole("link", { name: /Sara Ben Ali asked to connect/ });
  expect(answer.getAttribute("href")).toBe("/requests");
  expect(screen.queryByRole("status")).toBeNull();
});

test("a 409 on someone already connected shows Connected", async () => {
  mockApi(fetchMock).next(
    json(200, { items: [sara], nextCursor: null } satisfies Page),
    json(409, { detail: "Already connected" }),
    json(200, { items: [{ ...sara, connection: "connected" }], nextCursor: null } satisfies Page),
  );
  renderPage();
  search("sa");
  fireEvent.click(await screen.findByRole("button", { name: "Connect with Sara Ben Ali" }));
  expect(await screen.findByRole("button", { name: /^Connected with Sara Ben Ali/ })).toBeTruthy();
});

test("a failed request offers Retry, and Retry sends it again", async () => {
  const api = mockApi(fetchMock);
  api.next(
    json(200, { items: [sara], nextCursor: null } satisfies Page),
    json(503, { detail: "Try later" }),
    json(201, { id: "c1" }),
  );
  renderPage();
  search("sa");
  fireEvent.click(await screen.findByRole("button", { name: "Connect with Sara Ben Ali" }));
  fireEvent.click(await screen.findByRole("button", { name: /^Retry connecting with Sara Ben Ali/ }));
  expect(await screen.findByRole("button", { name: /^Request sent to Sara Ben Ali/ })).toBeTruthy();
  expect(api.calls()).toHaveLength(3);
});

test("someone who already asked links to Requests", async () => {
  mockApi(fetchMock).next(
    json(200, { items: [{ ...sara, connection: "pending_received" }], nextCursor: null } satisfies Page),
  );
  renderPage();
  search("sa");
  const link = await screen.findByRole("link", { name: /Sara Ben Ali asked to connect/ });
  expect(link.getAttribute("href")).toBe("/requests");
});

test("Show more asks for the next page with the cursor, and disappears on the last page", async () => {
  const api = mockApi(fetchMock);
  api.next(
    json(200, { items: [sara], nextCursor: "c1" } satisfies Page),
    json(200, { items: [lina], nextCursor: null } satisfies Page),
  );
  renderPage();
  search("a");

  fireEvent.click(await screen.findByRole("button", { name: "Show more" }));
  expect(await screen.findByText("Lina Haddad")).toBeTruthy();
  expect(new URL(api.calls()[1].url).searchParams.get("cursor")).toBe("c1");
  expect(screen.getByText("Sara Ben Ali")).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole("button", { name: "Show more" })).toBeNull());
});

test("says when no one matches", async () => {
  mockApi(fetchMock).next(json(200, { items: [], nextCursor: null } satisfies Page));
  renderPage();
  search("zzz");
  expect(await screen.findByText("No one found.")).toBeTruthy();
});

test("shows an error at once, and Try again loads the results", async () => {
  mockApi(fetchMock).next(json(501, { detail: "Not implemented yet" }), json(200, { items: [sara], nextCursor: null } satisfies Page));
  renderPage();
  search("sa");

  expect((await screen.findByRole("alert")).textContent).toContain("We could not load this list.");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Sara Ben Ali")).toBeTruthy();
});

test("treats a 422 as no match, since asking again cannot help", async () => {
  mockApi(fetchMock).next(json(422, { detail: "q has nothing to search" }));
  renderPage();
  search("!!!");

  expect(await screen.findByText("No one found.")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
});

test("caps the search box at the 50 characters the API accepts", () => {
  mockApi(fetchMock);
  renderPage();
  expect(screen.getByLabelText("Search people by name").getAttribute("maxlength")).toBe("50");
});
