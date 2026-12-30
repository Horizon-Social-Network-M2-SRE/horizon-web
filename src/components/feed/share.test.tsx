import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import FeedPage from "@/app/(app)/feed/page";
import { clearSession } from "@/lib/auth";
import type { Post } from "@/lib/feed";
import { json, mockApi } from "@/test/api-mock";

const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  globalThis.fetch = mock;
  return mock;
});

const original: Post = {
  id: "p1",
  author: { id: "u1", firstName: "Sara", lastName: "Ben Ali", avatarUrl: null },
  text: "Exam dates are out",
  createdAt: "2026-12-15T10:00:00Z",
  likeCount: 0,
  commentCount: 0,
  likedByMe: false,
  sharedFrom: null,
};
const repost: Post = {
  id: "p2",
  author: { id: "u2", firstName: "Alan", lastName: "Turing", avatarUrl: null },
  text: "",
  createdAt: "2026-12-15T11:00:00Z",
  likeCount: 0,
  commentCount: 0,
  likedByMe: false,
  sharedFrom: original,
};
const feed = (...items: Post[]) => json(200, { items, cursor: "c", hasMore: false, older: null });

beforeEach(() => {
  fetchMock.mockReset();
  clearSession();
});
afterEach(cleanup);

function renderFeed() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
      <FeedPage />
    </QueryClientProvider>,
  );
}
const shareButton = () => screen.getByRole("button", { name: /share/i }) as HTMLButtonElement;

test("a repost shows who shared it and the original author", async () => {
  mockApi(fetchMock).next(feed(repost));
  renderFeed();

  const row = await screen.findByRole("listitem");
  expect(within(row).getByText("Alan Turing")).toBeTruthy();
  expect(within(row).getByText("shared a post")).toBeTruthy();
  const quoted = within(row).getByRole("figure", { name: "Original post by Sara Ben Ali" });
  expect(within(quoted).getByText("Exam dates are out")).toBeTruthy();
});

test("sharing a post puts the repost at the top and marks the button", async () => {
  const api = mockApi(fetchMock);
  api.next(feed(original), json(201, repost));
  renderFeed();
  await screen.findByText("Exam dates are out");

  fireEvent.click(shareButton());

  expect(await screen.findByText("shared a post")).toBeTruthy();
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
  expect(api.calls()[1].method).toBe("POST");
  expect(new URL(api.calls()[1].url, "http://x").pathname).toMatch(/\/posts\/p1\/share$/);
  const done = screen.getByRole("button", { name: "Shared" }) as HTMLButtonElement;
  expect(done.disabled).toBe(true);
});

test("Share sits in the row of like and comment", async () => {
  mockApi(fetchMock).next(feed(original));
  renderFeed();
  await screen.findByText("Exam dates are out");

  const row = shareButton().parentElement!;
  expect(within(row).getByRole("button", { name: /like this post/ })).toBeTruthy();
  expect(within(row).getByRole("button", { name: /show the comments/ })).toBeTruthy();
  expect(shareButton().querySelector("svg")).toBeTruthy();
});

test("an already shared post is not listed twice", async () => {
  mockApi(fetchMock).next(feed(repost, original), json(200, repost));
  renderFeed();
  await screen.findByText("shared a post");

  fireEvent.click(screen.getAllByRole("button", { name: "Share" })[1]);

  expect(await screen.findByRole("button", { name: "Shared" })).toBeTruthy();
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
});

test.each([
  [403, "Only the author's connections can share this post."],
  [404, "This post is no longer available."],
  [429, "Too many requests in a short time. Please wait a moment and try again."],
  [503, "Your post was not shared. Please try again."],
])("a %i says why and lets the person try again", async (status, message) => {
  mockApi(fetchMock).next(feed(original), json(status, { detail: "no" }));
  renderFeed();
  await screen.findByText("Exam dates are out");

  fireEvent.click(shareButton());

  expect((await screen.findByRole("alert")).textContent).toBe(message);
  expect(shareButton().disabled).toBe(false);
});
