import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FeedList } from "@/components/feed/feed-list";
import { clearSession } from "@/lib/auth";
import type { Post } from "@/lib/feed";
import { type Comment, type CommentsPage, type LikeState, type PostCounts, retryAfterSeconds } from "@/lib/interactions";
import { json } from "@/test/api-mock";

// The API client keeps a reference to fetch when it is created: the mock must exist first.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  globalThis.fetch = mock;
  return mock;
});

const ME = { id: "u-me", firstName: "Nesrine", lastName: "Demo", avatarUrl: null };
const SARA = { id: "u-sara", firstName: "Sara", lastName: "Ben Ali", avatarUrl: null };

const BASE = { id: "p1", author: SARA, text: "Exam room changed to B12", createdAt: "2026-12-20T09:00:00Z" };
/** A post as the contract sends it, with the counters of backend #73. */
const post = (counts?: Partial<PostCounts>): Post => ({
  ...BASE,
  likeCount: 0,
  commentCount: 0,
  likedByMe: false,
  sharedFrom: null,
  ...counts,
});
/** A post from an API deployed before #73, which does not send the counters at all. */
const olderPost = () => BASE as Post;
const comment = (n: number, author = SARA): Comment => ({
  id: `c${n}`,
  postId: "p1",
  author,
  text: `Comment number ${n}`,
  createdAt: new Date(Date.parse("2026-12-20T10:00:00Z") + n * 60_000).toISOString(),
});
const page = (from: number, to: number, nextCursor: string | null, author = SARA): CommentsPage => ({
  items: Array.from({ length: to - from + 1 }, (_, i) => comment(from + i, author)),
  nextCursor,
});

type Answer = Response | Promise<Response>;
/** Answers by "METHOD /path" (the query string is checked by the tests themselves). */
let routes: Record<string, (request: Request) => Answer>;
const requests = () => fetchMock.mock.calls.map((call) => call[0] as Request);
const sent = (method: string, path: string) =>
  requests().filter((request) => request.method === method && new URL(request.url).pathname === `/api${path}`);

/** An answer the test releases when it wants, to look at the page while the request is on its way. */
function held() {
  let release!: (response: Response) => void;
  const answer = new Promise<Response>((resolve) => (release = resolve));
  return { answer, release: (response: Response) => act(async () => release(response)) };
}

beforeEach(() => {
  clearSession();
  fetchMock.mockReset();
  routes = { "GET /users/me": () => json(200, { ...ME, email: "nesrine@example.com", userType: "student", major: "SRE" }) };
  fetchMock.mockImplementation(async (input) => {
    const request = input as Request;
    const route = routes[`${request.method} ${new URL(request.url).pathname.replace(/^\/api/, "")}`];
    return route ? route(request) : json(500, { detail: "no mocked answer" });
  });
});
afterEach(cleanup);

function showFeed(first: Post) {
  routes["GET /feed"] = () => json(200, { items: [first], cursor: "f1", hasMore: false });
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <FeedList />
    </QueryClientProvider>,
  );
}

const heart = () => screen.getByRole("button", { name: /likes?, like this post/ });
const commentsButton = () => screen.getByRole("button", { name: /comments?, show the comments/ });
const commentField = () => screen.getByLabelText("Write a comment") as HTMLTextAreaElement;
const commentTexts = () => screen.queryAllByText(/^Comment number/).map((node) => node.textContent);

// The post card

test("a post without the new fields shows 0 likes, 0 comments and an unpressed heart", async () => {
  showFeed(olderPost());

  await screen.findByText("Exam room changed to B12");
  expect(heart().getAttribute("aria-pressed")).toBe("false");
  expect(heart().textContent).toContain("0");
  expect(heart().textContent).toContain("likes");
  expect(commentsButton().textContent).toContain("0");
  expect(commentsButton().getAttribute("aria-expanded")).toBe("false");
});

test("a post with the new fields shows its counters and my like", async () => {
  showFeed(post({ likeCount: 1, commentCount: 2, likedByMe: true }));

  await screen.findByText("Exam room changed to B12");
  expect(heart().getAttribute("aria-pressed")).toBe("true");
  expect(heart().textContent).toBe("1 like, like this post");
  expect(commentsButton().textContent).toBe("2 comments, show the comments");
});

// Likes

test("liking changes the heart and the count at once, then takes the API's count", async () => {
  const like = held();
  routes["PUT /posts/p1/like"] = () => like.answer;
  showFeed(post({ likeCount: 3, likedByMe: false }));
  await screen.findByText("Exam room changed to B12");

  fireEvent.click(heart());
  await waitFor(() => expect(heart().getAttribute("aria-pressed")).toBe("true"));
  expect(heart().textContent).toContain("4");
  expect(sent("PUT", "/posts/p1/like")).toHaveLength(1);

  await like.release(json(200, { likeCount: 7, likedByMe: true } satisfies LikeState));
  await waitFor(() => expect(heart().textContent).toContain("7"));
  expect(heart().getAttribute("aria-pressed")).toBe("true");
});

test("unliking sends DELETE and lowers the count", async () => {
  routes["DELETE /posts/p1/like"] = () => json(200, { likeCount: 2, likedByMe: false } satisfies LikeState);
  showFeed(post({ likeCount: 3, likedByMe: true }));
  await screen.findByText("Exam room changed to B12");

  fireEvent.click(heart());
  await waitFor(() => expect(heart().getAttribute("aria-pressed")).toBe("false"));
  expect(heart().textContent).toContain("2");
  expect(sent("DELETE", "/posts/p1/like")).toHaveLength(1);
});

test("a refused like goes back to what it was and says so", async () => {
  const like = held();
  routes["PUT /posts/p1/like"] = () => like.answer;
  showFeed(post({ likeCount: 3, likedByMe: false }));
  await screen.findByText("Exam room changed to B12");

  fireEvent.click(heart());
  await waitFor(() => expect(heart().textContent).toContain("4"));
  await like.release(json(500, { detail: "Oops" }));

  expect((await screen.findByRole("alert")).textContent).toBe("Your like was not saved. Please try again.");
  expect(heart().getAttribute("aria-pressed")).toBe("false");
  expect(heart().textContent).toContain("3");
});

test("a double click sends one change, not a like and an unlike", async () => {
  const like = held();
  routes["PUT /posts/p1/like"] = () => like.answer;
  routes["DELETE /posts/p1/like"] = () => json(200, { likeCount: 3, likedByMe: false });
  showFeed(post({ likeCount: 3, likedByMe: false }));
  await screen.findByText("Exam room changed to B12");

  fireEvent.click(heart());
  fireEvent.click(heart());
  fireEvent.click(heart());
  await like.release(json(200, { likeCount: 4, likedByMe: true }));

  await waitFor(() => expect(heart().textContent).toContain("4"));
  expect(sent("PUT", "/posts/p1/like")).toHaveLength(1);
  expect(sent("DELETE", "/posts/p1/like")).toHaveLength(0);
  expect(heart().getAttribute("aria-pressed")).toBe("true");
});

test("too many likes: rolled back, with the wait from Retry-After", async () => {
  routes["PUT /posts/p1/like"] = () =>
    new Response(JSON.stringify({ detail: "Too many requests" }), { status: 429, headers: { "Retry-After": "30" } });
  showFeed(post({ likeCount: 3 }));
  await screen.findByText("Exam room changed to B12");

  fireEvent.click(heart());
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Too many requests in a short time. Please wait 30 seconds and try again.",
  );
  expect(heart().textContent).toContain("3");
});

test("liking a post that was deleted says the post is gone", async () => {
  routes["PUT /posts/p1/like"] = () => json(404, { detail: "Post not found" });
  showFeed(post());
  await screen.findByText("Exam room changed to B12");

  fireEvent.click(heart());
  expect((await screen.findByRole("alert")).textContent).toBe("This post is no longer available.");
  expect(heart().getAttribute("aria-pressed")).toBe("false");
});

test("a like made while Show more is loading stays when the longer feed arrives", async () => {
  // 20 posts fill the first read, so Show more is offered; p1 is the one liked.
  const others = (n: number) =>
    Array.from({ length: n }, (_, i): Post => ({ ...post(), id: `p${i + 2}`, text: `Other post ${i + 2}` }));
  const longer = held();
  routes["GET /feed"] = (request) =>
    new URL(request.url).searchParams.get("limit") === "50"
      ? longer.answer
      : json(200, { items: [post({ likeCount: 3 }), ...others(19)], cursor: "f1", hasMore: true });
  routes["PUT /posts/p1/like"] = () => json(200, { likeCount: 4, likedByMe: true } satisfies LikeState);
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <FeedList />
    </QueryClientProvider>,
  );
  const p1Heart = () => within(document.getElementById("post-p1")!).getByRole("button", { name: /likes?, like this post/ });

  fireEvent.click(await screen.findByRole("button", { name: "Show more" }));
  await waitFor(() => expect(requests().some((r) => new URL(r.url).searchParams.get("limit") === "50")).toBe(true));
  fireEvent.click(p1Heart());
  await waitFor(() => expect(p1Heart().textContent).toContain("4"));

  // The longer feed was read before the like was saved: it still has the old counters of p1.
  await longer.release(json(200, { items: [post({ likeCount: 3 }), ...others(24)], cursor: "f2", hasMore: false }));
  await screen.findByText("Other post 25");
  expect(p1Heart().getAttribute("aria-pressed")).toBe("true");
  expect(p1Heart().textContent).toContain("4");
});

// Comments

test("comments open oldest first, 20 at a time, and Show more comments reads the next page", async () => {
  routes["GET /posts/p1/comments"] = (request) =>
    json(200, new URL(request.url).searchParams.get("cursor") === "c20" ? page(21, 23, null) : page(1, 20, "c20"));
  showFeed(post({ commentCount: 23 }));
  await screen.findByText("Exam room changed to B12");

  fireEvent.click(commentsButton());
  expect(commentsButton().getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByText("Loading comments…")).toBeTruthy();
  expect(await screen.findByText("Comment number 1")).toBeTruthy();
  expect(commentTexts()).toHaveLength(20);
  const [first] = sent("GET", "/posts/p1/comments");
  expect(new URL(first.url).searchParams.get("limit")).toBe("20");
  expect(new URL(first.url).searchParams.has("cursor")).toBe(false);

  fireEvent.click(screen.getByRole("button", { name: "Show more comments" }));
  expect(await screen.findByText("Comment number 23")).toBeTruthy();
  expect(commentTexts()).toEqual(Array.from({ length: 23 }, (_, i) => `Comment number ${i + 1}`));
  expect(new URL(sent("GET", "/posts/p1/comments")[1].url).searchParams.get("cursor")).toBe("c20");
  expect(screen.queryByRole("button", { name: "Show more comments" })).toBeNull();
});

test("a post with no comments says so, and the comments close again", async () => {
  routes["GET /posts/p1/comments"] = () => json(200, page(1, 0, null));
  showFeed(post());
  await screen.findByText("Exam room changed to B12");

  fireEvent.click(commentsButton());
  expect(await screen.findByText("No comments yet. Write the first one.")).toBeTruthy();
  fireEvent.click(commentsButton());
  expect(screen.queryByLabelText("Write a comment")).toBeNull();
});

test("a new comment is sent trimmed, the button waits, then it shows at the end and the count goes up", async () => {
  const reply = held();
  routes["GET /posts/p1/comments"] = () => json(200, page(1, 2, null));
  routes["POST /posts/p1/comments"] = () => reply.answer;
  showFeed(post({ commentCount: 2 }));
  await screen.findByText("Exam room changed to B12");
  fireEvent.click(commentsButton());
  await screen.findByText("Comment number 2");

  fireEvent.change(commentField(), { target: { value: "  See you there  " } });
  expect(document.getElementById("comment-count-p1")?.textContent).toBe("13 / 500 characters");
  fireEvent.click(screen.getByRole("button", { name: "Comment" }));
  const sending = await screen.findByRole("button", { name: "Sending…" });
  expect((sending as HTMLButtonElement).disabled).toBe(true);
  expect(await sent("POST", "/posts/p1/comments")[0].json()).toEqual({ text: "See you there" });

  await reply.release(json(201, { ...comment(3, ME), text: "See you there" } satisfies Comment));
  expect(await screen.findByText("See you there")).toBeTruthy();
  expect(commentField().value).toBe("");
  expect(commentsButton().textContent).toBe("3 comments, show the comments");
  const items = within(screen.getByRole("region", { name: "Comments" })).getAllByRole("listitem");
  expect(items.at(-1)?.textContent).toContain("See you there");
});

test("an empty or too long comment is not sent and says why", async () => {
  routes["GET /posts/p1/comments"] = () => json(200, page(1, 0, null));
  showFeed(post());
  await screen.findByText("Exam room changed to B12");
  fireEvent.click(commentsButton());
  await screen.findByText("No comments yet. Write the first one.");

  fireEvent.change(commentField(), { target: { value: "   " } });
  fireEvent.click(screen.getByRole("button", { name: "Comment" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Write something first.");

  fireEvent.change(commentField(), { target: { value: "a".repeat(501) } });
  fireEvent.click(screen.getByRole("button", { name: "Comment" }));
  expect((await screen.findByRole("alert")).textContent).toBe("A comment can be at most 500 characters.");
  expect(sent("POST", "/posts/p1/comments")).toHaveLength(0);
});

test("a comment refused with a 422 shows the API's reason under the field and keeps the text", async () => {
  routes["GET /posts/p1/comments"] = () => json(200, page(1, 0, null));
  routes["POST /posts/p1/comments"] = () =>
    json(422, { detail: [{ loc: ["body", "text"], msg: "Value error, Text must not be only spaces" }] });
  showFeed(post());
  await screen.findByText("Exam room changed to B12");
  fireEvent.click(commentsButton());
  await screen.findByText("No comments yet. Write the first one.");

  fireEvent.change(commentField(), { target: { value: "Hello" } });
  fireEvent.click(screen.getByRole("button", { name: "Comment" }));
  const problem = await screen.findByRole("alert");
  expect(problem.textContent).toBe("Your comment was refused: Text must not be only spaces");
  expect(commentField().getAttribute("aria-describedby")).toContain(problem.id);
  expect(commentField().value).toBe("Hello");
});

test("too many comments: a 429 without Retry-After asks to wait a moment", async () => {
  routes["GET /posts/p1/comments"] = () => json(200, page(1, 0, null));
  routes["POST /posts/p1/comments"] = () => json(429, { detail: "Too many requests" });
  showFeed(post());
  await screen.findByText("Exam room changed to B12");
  fireEvent.click(commentsButton());
  await screen.findByText("No comments yet. Write the first one.");

  fireEvent.change(commentField(), { target: { value: "Hello" } });
  fireEvent.click(screen.getByRole("button", { name: "Comment" }));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Too many requests in a short time. Please wait a moment and try again.",
  );
});

test("only my comments can be deleted, after a confirmation; Cancel keeps it", async () => {
  routes["GET /posts/p1/comments"] = () => json(200, { items: [comment(1), comment(2, ME)], nextCursor: null });
  routes["DELETE /posts/p1/comments/c2"] = () => new Response(null, { status: 204 });
  showFeed(post({ commentCount: 2 }));
  await screen.findByText("Exam room changed to B12");
  fireEvent.click(commentsButton());
  await screen.findByText("Comment number 2");

  const deletes = await screen.findAllByRole("button", { name: "Delete your comment" });
  expect(deletes).toHaveLength(1);
  const [saraRow, myRow] = within(screen.getByRole("region", { name: "Comments" })).getAllByRole("listitem");
  expect(within(saraRow).queryByRole("button", { name: /Delete/ })).toBeNull();

  fireEvent.click(deletes[0]);
  const confirm = within(myRow).getByRole("group", { name: "Delete your comment?" });
  expect(document.activeElement).toBe(within(confirm).getByRole("button", { name: "Delete" }));
  fireEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
  expect(screen.getByText("Comment number 2")).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Delete your comment" }));
  expect(sent("DELETE", "/posts/p1/comments/c2")).toHaveLength(0);

  fireEvent.click(screen.getByRole("button", { name: "Delete your comment" }));
  fireEvent.click(within(screen.getByRole("group", { name: "Delete your comment?" })).getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(screen.queryByText("Comment number 2")).toBeNull());
  expect(sent("DELETE", "/posts/p1/comments/c2")).toHaveLength(1);
  expect(screen.getByText("Comment number 1")).toBeTruthy();
  expect(commentsButton().textContent).toBe("1 comment, show the comments");
});

// Retry-After

test("Retry-After is read as seconds or as a date", () => {
  const now = Date.parse("2026-12-25T10:00:00Z");
  expect(retryAfterSeconds("30", now)).toBe(30);
  expect(retryAfterSeconds("1.2", now)).toBe(2);
  expect(retryAfterSeconds("Fri, 25 Dec 2026 10:00:45 GMT", now)).toBe(45);
  expect(retryAfterSeconds("Fri, 25 Dec 2026 09:00:00 GMT", now)).toBe(0);
  expect(retryAfterSeconds(null, now)).toBeUndefined();
  expect(retryAfterSeconds("soon", now)).toBeUndefined();
});
