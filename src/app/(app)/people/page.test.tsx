import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
type Suggestions = components["schemas"]["Suggestions"];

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

const suggest = (...items: Suggestions["items"]) => json(200, { items } satisfies Suggestions);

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
  return client;
}

function search(text: string) {
  fireEvent.change(screen.getByLabelText("Search people by name"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
}

const connect = (name: string) => fireEvent.click(screen.getByRole("button", { name: `Connect with ${name}` }));

test("with no search, lists the suggested people, best first", async () => {
  const api = mockApi(fetchMock, { suggestions: [() => suggest(sara, { ...lina, connection: "none" })] });
  renderPage();
  expect(screen.getByRole("status").textContent).toBe("Loading people…");
  const list = await screen.findByRole("list", { name: "Suggested people" });
  expect(within(list).getAllByRole("button").map((button) => button.textContent)).toEqual([
    "Connect with Sara Ben Ali",
    "Connect with Lina Haddad",
  ]);
  expect(new URL(api.suggestionCalls()[0].url).searchParams.get("limit")).toBe("5");
  expect(api.calls()).toHaveLength(0);
});

test("Connect on a suggestion keeps the row, the focus, and says Request sent", async () => {
  const api = mockApi(fetchMock, { suggestions: [() => suggest(sara)] });
  api.next(json(201, { id: "c1" }));
  renderPage();
  const button = await screen.findByRole("button", { name: "Connect with Sara Ben Ali" });
  button.focus();
  fireEvent.click(button);
  expect(await screen.findByRole("button", { name: "Request sent to Sara Ben Ali" })).toBe(button);
  expect(document.activeElement).toBe(button);
  expect(await api.calls()[0].clone().json()).toEqual({ userId: "u1" });
  expect(api.suggestionCalls()).toHaveLength(1);
});

test("a search replaces the suggestions, and emptying the box brings them back as they were", async () => {
  const api = mockApi(fetchMock, { suggestions: [() => suggest(sara)] });
  api.next(json(201, { id: "c1" }), json(200, { items: [omar], nextCursor: null } satisfies Page));
  renderPage();
  await screen.findByText("Sara Ben Ali");
  connect("Sara Ben Ali");
  await screen.findByRole("button", { name: "Request sent to Sara Ben Ali" });

  search("om");
  expect(await screen.findByText("Omar Trabelsi")).toBeTruthy();
  expect(screen.getByRole("list", { name: "Search results" })).toBeTruthy();
  expect(screen.queryByText("Sara Ben Ali")).toBeNull();

  fireEvent.change(screen.getByLabelText("Search people by name"), { target: { value: "" } });
  expect(screen.getByRole("button", { name: "Request sent to Sara Ben Ali" })).toBeTruthy();
  expect(screen.queryByText("Omar Trabelsi")).toBeNull();
});

test("someone asked from a search says Request sent among the suggestions too", async () => {
  const api = mockApi(fetchMock, { suggestions: [() => suggest(sara)] });
  api.next(json(200, { items: [sara], nextCursor: null } satisfies Page), json(201, { id: "c1" }));
  renderPage();
  await screen.findByRole("list", { name: "Suggested people" });
  search("sa");
  await screen.findByRole("list", { name: "Search results" });
  connect("Sara Ben Ali");
  await screen.findByRole("button", { name: "Request sent to Sara Ben Ali" });
  fireEvent.change(screen.getByLabelText("Search people by name"), { target: { value: "" } });
  expect(screen.getByRole("list", { name: "Suggested people" }).textContent).toContain("Request sent to Sara Ben Ali");
});

test("a 409 on a suggestion reads them again, and says why the person left", async () => {
  const api = mockApi(fetchMock, {
    suggestions: [
      () => suggest(sara, { ...lina, connection: "none" }),
      () => suggest({ ...lina, connection: "none" }),
    ],
  });
  api.next(json(409, { detail: "Already connected" }));
  renderPage();
  await screen.findByText("Sara Ben Ali");
  connect("Sara Ben Ali");
  const line = await screen.findByText(/already a request or a connection between you and Sara Ben Ali/);
  expect(document.activeElement).toBe(line);
  expect(within(line).getByRole("link", { name: "See Requests" }).getAttribute("href")).toBe("/requests");
  expect(screen.queryByRole("button", { name: /Sara Ben Ali/ })).toBeNull();
  expect(screen.getByText("Lina Haddad")).toBeTruthy();
});

test("a refetch drops someone connected elsewhere", async () => {
  mockApi(fetchMock, {
    suggestions: [
      () => suggest(sara, { ...lina, connection: "none" }),
      () => suggest({ ...lina, connection: "none" }),
    ],
  });
  const client = renderPage();
  await screen.findByText("Sara Ben Ali");
  await act(() => client.refetchQueries());
  await waitFor(() => expect(screen.queryByText("Sara Ben Ali")).toBeNull());
  expect(screen.getByText("Lina Haddad")).toBeTruthy();
});

test("a refetch that fails keeps the people already on screen", async () => {
  const api = mockApi(fetchMock, {
    suggestions: [
      () => suggest(sara),
      () => json(500, { detail: "x" }),
    ],
  });
  const client = renderPage();
  await screen.findByText("Sara Ben Ali");
  await act(() => client.refetchQueries());
  expect(api.suggestionCalls()).toHaveLength(2);
  expect(screen.getByText("Sara Ben Ali")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("says when there is no one to suggest", async () => {
  mockApi(fetchMock, { suggestions: [() => suggest()] });
  renderPage();
  expect(await screen.findByText("No one to suggest yet.")).toBeTruthy();
});

test("suggestions that fail show an error, and Try again loads them", async () => {
  mockApi(fetchMock, {
    suggestions: [
      () => json(500, { detail: "x" }),
      () => suggest(sara),
    ],
  });
  renderPage();
  expect((await screen.findByRole("alert")).textContent).toBe("We could not load this list.");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Sara Ben Ali")).toBeTruthy();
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
