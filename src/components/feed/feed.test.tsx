import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import FeedPage from "@/app/(app)/feed/page";
import type { components } from "@/lib/api/schema";
import { clearSession, getAccessToken, login } from "@/lib/auth";
import type { Post } from "@/lib/feed";
import { json, mockApi, tooMany } from "@/test/api-mock";

// The API client keeps a reference to fetch when it is created: the mock must exist first.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  globalThis.fetch = mock;
  return mock;
});

type FeedPageBody = components["schemas"]["FeedPage"];

// Fixtures typed with the generated schema: a field renamed in the contract breaks these tests.
const START = Date.parse("2026-12-15T10:00:00Z");
/** Post number `n`: the higher, the newer (one minute apart). */
const postNumber = (n: number): Post => ({
  id: `p${n}`,
  author: { id: "u1", firstName: "Sara", lastName: "Ben Ali", avatarUrl: null },
  text: `Post number ${n}`,
  createdAt: new Date(START + n * 60_000).toISOString(),
  likeCount: 0,
  commentCount: 0,
  likedByMe: false,
  sharedFrom: null,
});
/** An answer of GET /feed with posts `from` down to `to`, newest first. */
const feed = (from: number, to: number) =>
  json(200, {
    items: Array.from({ length: from - to + 1 }, (_, i) => postNumber(from - i)),
    cursor: "c",
    hasMore: false,
    older: null,
  } satisfies FeedPageBody);
const emptyFeed = () => json(200, { items: [], cursor: null, hasMore: false, older: null } satisfies FeedPageBody);

beforeEach(() => {
  fetchMock.mockReset();
  clearSession();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function renderFeed() {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <FeedPage />
    </QueryClientProvider>,
  );
  return client;
}

const field = () => screen.getByLabelText("Write a post") as HTMLTextAreaElement;
const write = (value: string) => fireEvent.change(field(), { target: { value } });
const send = () => fireEvent.click(screen.getByRole("button", { name: "Post" }));
const texts = () => screen.queryAllByText(/^Post number/).map((node) => node.textContent);

// The list

test("says it is loading, then shows the posts in the order of the API, with author and date", async () => {
  const api = mockApi(fetchMock);
  api.next(feed(2, 1));
  renderFeed();

  expect(screen.getByText("Loading…")).toBeTruthy();
  expect(await screen.findByText("Post number 2")).toBeTruthy();
  expect(texts()).toEqual(["Post number 2", "Post number 1"]);
  const [first] = screen.getAllByRole("listitem");
  expect(within(first).getByText("Sara Ben Ali")).toBeTruthy();
  expect(within(first).getByText("SB")).toBeTruthy();
  const date = first.querySelector("time");
  expect(date?.dateTime).toBe("2026-12-15T10:02:00.000Z");
  expect(date?.textContent).toContain("15 Dec 2026");
  expect(new URL(api.calls()[0].url).searchParams.get("limit")).toBe("20");
});

test("shows the author's photo when there is one", async () => {
  const avatarUrl = "https://cdn.example/sara.png";
  const post = { ...postNumber(1), author: { ...postNumber(1).author, avatarUrl } };
  mockApi(fetchMock).next(json(200, { items: [post], cursor: "c", hasMore: false, older: null } satisfies FeedPageBody));
  renderFeed();

  await screen.findByText("Post number 1");
  expect(document.querySelector("li img")?.getAttribute("src")).toBe(avatarUrl);
});

test("an empty feed says what will appear", async () => {
  mockApi(fetchMock).next(emptyFeed());
  renderFeed();

  expect(await screen.findByText("Nothing here yet.")).toBeTruthy();
});

test("a failed load shows an error, and Try again loads the posts", async () => {
  mockApi(fetchMock).next(json(500, { detail: "Oops" }), feed(1, 1));
  renderFeed();

  expect((await screen.findByRole("alert")).textContent).toContain("We could not load this list.");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Post number 1")).toBeTruthy();
});

test("Show more reads the longest list, moves the focus to the first new post, and goes away", async () => {
  const api = mockApi(fetchMock);
  api.next(feed(60, 41), feed(60, 11));
  renderFeed();

  fireEvent.click(await screen.findByRole("button", { name: "Show more" }));
  expect(await screen.findByText("Post number 11")).toBeTruthy();
  expect(new URL(api.calls()[1].url).searchParams.get("limit")).toBe("50");
  expect(texts()).toHaveLength(50);
  expect(document.activeElement?.id).toBe("post-p40");
  expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
});

test("no Show more when the first read has every post", async () => {
  mockApi(fetchMock).next(feed(19, 1));
  renderFeed();

  await screen.findByText("Post number 19");
  expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
});

test("a failed Show more keeps the posts and can be pressed again", async () => {
  mockApi(fetchMock).next(feed(60, 41), json(503, { detail: "Try later" }), feed(60, 11));
  renderFeed();

  fireEvent.click(await screen.findByRole("button", { name: "Show more" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Could not load more posts.");
  expect(texts()).toHaveLength(20);

  fireEvent.click(screen.getByRole("button", { name: "Show more" }));
  expect(await screen.findByText("Post number 11")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

// The form

test("a published post goes to the top; the field is emptied and has the focus", async () => {
  const api = mockApi(fetchMock);
  api.next(feed(2, 1), json(201, postNumber(3)));
  renderFeed();
  await screen.findByText("Post number 2");

  write("  Post number 3 ");
  send();

  expect(await screen.findByText("Post number 3", { selector: "li p" })).toBeTruthy();
  expect(texts()).toEqual(["Post number 3", "Post number 2", "Post number 1"]);
  expect(field().value).toBe("");
  expect(document.activeElement).toBe(field());
  expect(screen.getByText("Your post is published.").getAttribute("role")).toBe("status");
  const request = api.calls()[1];
  expect(`${request.method} ${new URL(request.url).pathname}`).toBe("POST /api/posts");
  expect(await request.json()).toEqual({ text: "Post number 3" });
});

test("the first post replaces the empty state", async () => {
  mockApi(fetchMock).next(emptyFeed(), json(201, postNumber(1)));
  renderFeed();
  await screen.findByText("Nothing here yet.");

  write("Post number 1");
  send();

  expect(await screen.findByText("Post number 1", { selector: "li p" })).toBeTruthy();
  expect(screen.queryByText("Nothing here yet.")).toBeNull();
});

test("a refresh that does not have the new post yet keeps it, then shows it once", async () => {
  const api = mockApi(fetchMock);
  api.next(feed(2, 1), json(201, postNumber(3)));
  const client = renderFeed();
  await screen.findByText("Post number 2");
  write("Post number 3");
  send();
  await screen.findByText("Post number 3", { selector: "li p" });

  // The API adds a post to the feeds shortly after it answered POST /posts.
  api.next(feed(2, 1));
  await client.refetchQueries({ queryKey: ["feed"] });
  expect(texts()).toEqual(["Post number 3", "Post number 2", "Post number 1"]);

  api.next(feed(4, 1));
  await client.refetchQueries({ queryKey: ["feed"] });
  await screen.findByText("Post number 4");
  expect(texts()).toEqual(["Post number 4", "Post number 3", "Post number 2", "Post number 1"]);
});

test("posting after a failed load shows the post and loads the rest", async () => {
  mockApi(fetchMock).next(json(500, { detail: "Oops" }), json(201, postNumber(3)), feed(2, 1));
  renderFeed();
  await screen.findByRole("alert");

  write("Post number 3");
  send();

  expect(await screen.findByText("Post number 1")).toBeTruthy();
  expect(texts()).toEqual(["Post number 3", "Post number 2", "Post number 1"]);
});

test("while sending, the button is disabled and reads Posting…", async () => {
  let answer!: (response: Response) => void;
  fetchMock.mockImplementation((input) =>
    (input as Request).method === "POST"
      ? new Promise<Response>((resolve) => (answer = resolve))
      : Promise.resolve(emptyFeed()),
  );
  renderFeed();
  write("Post number 1");
  send();

  const button = (await screen.findByRole("button", { name: "Posting…" })) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  expect(field().readOnly).toBe(true);
  answer(json(201, postNumber(1)));
  expect(await screen.findByRole("button", { name: "Post" })).toBeTruthy();
});

test("an empty post, or one over 1000 characters, is not sent", async () => {
  const api = mockApi(fetchMock);
  api.next(emptyFeed());
  renderFeed();
  await screen.findByText("Nothing here yet.");

  write("   ");
  send();
  expect(screen.getByRole("alert").textContent).toBe("Write something first.");
  expect(document.activeElement).toBe(field());

  write("x".repeat(1001));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText(/^1001 \/ 1000/)).toBeTruthy();
  send();
  expect(screen.getByRole("alert").textContent).toBe("A post can be at most 1000 characters.");
  expect(field().getAttribute("aria-invalid")).toBe("true");
  expect(api.calls()).toHaveLength(1);
});

test("counts characters as the API does: an emoji is one", () => {
  mockApi(fetchMock);
  renderFeed();

  write(" 👋👋 ");
  expect(screen.getByText(/^2 \/ 1000/)).toBeTruthy();
});

test.each([
  ["a 503", () => json(503, { detail: "Try later" }), "Horizon is busy right now."],
  ["a 422", () => json(422, { detail: [{ loc: ["body", "text"], msg: "too long", type: "x" }] }), "Your post was refused: too long"],
  ["a 500", () => json(500, { detail: "Oops" }), "Your post could not be published."],
])("%s keeps the text and says what happened", async (_, refusal, message) => {
  mockApi(fetchMock).next(emptyFeed(), refusal());
  renderFeed();
  await screen.findByText("Nothing here yet.");

  write("Post number 1");
  send();

  expect((await screen.findByRole("alert")).textContent).toContain(message);
  expect(field().value).toBe("Post number 1");
  expect(document.activeElement).toBe(field());
});

test("no answer (network) keeps the text and says so", async () => {
  fetchMock.mockImplementation((input) =>
    (input as Request).method === "POST" ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve(emptyFeed()),
  );
  renderFeed();
  write("Post number 1");
  send();

  expect((await screen.findByRole("alert")).textContent).toContain("We could not reach Horizon.");
  expect(field().value).toBe("Post number 1");
});

test("a 429 keeps the text, which can still be edited, and Post comes back when the wait ends", async () => {
  // Only the countdown's clock is fake: Testing Library and TanStack Query keep their real timers.
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  const api = mockApi(fetchMock);
  api.next(emptyFeed(), tooMany("20"));
  renderFeed();
  await screen.findByText("Nothing here yet.");
  const button = () => screen.getByRole("button", { name: "Post" }) as HTMLButtonElement;

  write("Post number 1");
  send();
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Too many posts, comments or shares in a short time. Your text is still here. You can post again in 20 seconds.",
  );
  expect(field().value).toBe("Post number 1");
  expect(field().getAttribute("aria-invalid")).toBeNull(); // nothing is wrong with the text
  expect(document.activeElement).toBe(field());

  // Typing meanwhile does not hide the wait or bring the button back.
  write("Post number 2");
  act(() => vi.advanceTimersByTime(19_000));
  expect(screen.getByText(/You can post again in 1 second\.$/)).toBeTruthy();
  expect(button().disabled).toBe(true);
  fireEvent.submit(field().closest("form")!);
  expect(api.calls()).toHaveLength(2);

  act(() => vi.advanceTimersByTime(1_000));
  expect(screen.getByRole("alert").textContent).toBe("You can post again now.");
  api.next(json(201, postNumber(2)));
  fireEvent.click(button());
  expect(await screen.findByText("Post number 2", { selector: "li p" })).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(field().value).toBe("");
});

// The session

test("a 429 after the token was refreshed keeps the text and the session", async () => {
  const token = (value: string) => json(200, { access_token: value, token_type: "bearer", expires_in: 900 });
  const api = mockApi(fetchMock);
  api.next(token("t0"));
  await login("sara.demo@horizon.example", "Demo-pass-123");
  api.next(emptyFeed(), json(401, { detail: "Invalid token" }), token("t1"), tooMany("20"));
  renderFeed();
  await screen.findByText("Nothing here yet.");

  write("Post number 1");
  send();
  expect((await screen.findByRole("alert")).textContent).toContain("You can post again in 20 seconds.");
  expect(field().value).toBe("Post number 1");
  expect(getAccessToken()).toBe("t1");
});

test("an expired token is refreshed once for the feed, a post and the people search", async () => {
  const token = (value: string) => json(200, { access_token: value, token_type: "bearer", expires_in: 900 });
  const expired = () => json(401, { detail: "Invalid token" });
  const api = mockApi(fetchMock);
  api.next(token("t0"));
  await login("sara.demo@horizon.example", "Demo-pass-123");
  api.next(expired(), token("t1"), feed(1, 1));
  renderFeed();
  await screen.findByText("Post number 1");

  api.next(expired(), token("t2"), json(201, postNumber(2)));
  write("Post number 2");
  send();
  await screen.findByText("Post number 2", { selector: "li p" });

  api.next(expired(), token("t3"), json(200, { items: [], nextCursor: null }));
  fireEvent.change(screen.getByLabelText("Search people by name"), { target: { value: "sa" } });
  fireEvent.click(screen.getByRole("button", { name: "Search", hidden: true }));
  await screen.findByText("No one found.");

  expect(api.calls().slice(1).map((r) => `${new URL(r.url).pathname} ${r.headers.get("Authorization") ?? "-"}`)).toEqual([
    "/api/feed Bearer t0",
    "/api/auth/refresh -",
    "/api/feed Bearer t1",
    "/api/posts Bearer t1",
    "/api/auth/refresh -",
    "/api/posts Bearer t2",
    "/api/users Bearer t2",
    "/api/auth/refresh -",
    "/api/users Bearer t3",
  ]);
});
