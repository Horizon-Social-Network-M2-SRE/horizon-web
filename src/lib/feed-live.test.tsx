// S3-08: a WebSocket nudge, or, while it is disabled or down, a poll, keeps the feed current.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { components } from "@/lib/api/schema";
import { clearSession, login } from "@/lib/auth";
import { FEED_KEY, type Feed } from "@/lib/feed";
import { useLiveFeed } from "@/lib/feed-live";
import { json, mockApi } from "@/test/api-mock";

type FeedPageBody = components["schemas"]["FeedPage"];
type LiveEvent = components["schemas"]["LiveEvent"];
type LoginBody = components["schemas"]["TokenResponse"];

const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  globalThis.fetch = mock;
  return mock;
});

/** Stands in for the browser's WebSocket: a test fires its handlers itself, nothing opens for real. */
class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;

  constructor(
    readonly url: string,
    readonly protocols: string[],
  ) {
    FakeWebSocket.instances.push(this);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.onclose?.({ code: 1000 });
  }
}

vi.stubGlobal("WebSocket", FakeWebSocket);

const post = (id: string, minute: number) => ({
  id,
  author: { id: "u1", firstName: "Sara", lastName: "Ben Ali", avatarUrl: null },
  text: `Post ${id}`,
  createdAt: new Date(Date.parse("2026-12-15T10:00:00Z") + minute * 60_000).toISOString(),
  likeCount: 0,
  commentCount: 0,
  likedByMe: false,
  sharedFrom: null,
});
const page = (items: ReturnType<typeof post>[], cursor: string | null, hasMore = false) =>
  json(200, { items, cursor, hasMore, older: null } satisfies FeedPageBody);

/** A message as the api sends it, checked against the contract. */
const message = (event: LiveEvent) => ({ data: JSON.stringify(event) });
const feedPost: LiveEvent = {
  type: "feed.post",
  postId: "6b0b8e4c90f036645dc31e47",
  authorId: "6b0b8e4c90f036645dc31e48",
  createdAt: "2026-12-15T10:03:00.123000Z",
};

beforeEach(() => {
  fetchMock.mockReset();
  FakeWebSocket.instances = [];
  clearSession();
});
afterEach(() => {
  cleanup(); // unmounts the hook: closes its socket and clears its timers before the next test
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

function client() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData<Feed>(FEED_KEY, { posts: [post("p1", 1)], limit: 20, canShowMore: false, cursor: "c1" });
  return queryClient;
}

function mount(queryClient: QueryClient) {
  return renderHook(() => useLiveFeed(), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
}

/** A token to connect with: queues its own answer, ahead of whatever a test queues next. */
async function signIn(api: ReturnType<typeof mockApi>) {
  api.next(json(200, { access_token: "tok", token_type: "bearer", expires_in: 900 } satisfies LoginBody));
  await login("ada@example.com", "correct horse battery");
}

test("opens the socket with the access token as a subprotocol", async () => {
  const api = mockApi(fetchMock);
  await signIn(api);

  mount(client());

  const [socket] = FakeWebSocket.instances;
  expect(socket.url).toBe(`ws://${window.location.host}/ws`);
  expect(socket.protocols).toEqual(["horizon.v1", "bearer.tok"]);
});

test("a feed.post nudge reads only what is newer and adds it at the top", async () => {
  const api = mockApi(fetchMock);
  await signIn(api);
  const queryClient = client();
  api.next(page([post("p2", 2)], "c2"));

  mount(queryClient);
  FakeWebSocket.instances[0]!.onopen?.(); // the catch-up read that opening the socket itself triggers
  await waitFor(() => expect(queryClient.getQueryData<Feed>(FEED_KEY)?.cursor).toBe("c2"));
  expect(queryClient.getQueryData<Feed>(FEED_KEY)?.posts.map((p) => p.id)).toEqual(["p2", "p1"]);

  api.next(page([post("p3", 3)], "c3"));
  FakeWebSocket.instances[0]!.onmessage?.(message(feedPost));
  await waitFor(() => expect(queryClient.getQueryData<Feed>(FEED_KEY)?.cursor).toBe("c3"));
  expect(queryClient.getQueryData<Feed>(FEED_KEY)?.posts.map((p) => p.id)).toEqual(["p3", "p2", "p1"]);
});

test("a duplicate nudge (retried fan-out) does not duplicate the post", async () => {
  const api = mockApi(fetchMock);
  await signIn(api);
  const queryClient = client();
  api.next(page([post("p2", 2)], "c2"));

  mount(queryClient);
  FakeWebSocket.instances[0]!.onopen?.();
  await waitFor(() => expect(queryClient.getQueryData<Feed>(FEED_KEY)?.cursor).toBe("c2"));

  api.next(page([post("p2", 2)], "c2")); // the same post the API already gave (cursor unchanged)
  FakeWebSocket.instances[0]!.onmessage?.(message({ type: "resync" }));
  await waitFor(() => expect(api.calls()).toHaveLength(3)); // login + two catch-up reads
  expect(queryClient.getQueryData<Feed>(FEED_KEY)?.posts.map((p) => p.id)).toEqual(["p2", "p1"]);
});

test.each(["not json", "null", "[]", '"feed.post"', "{}", '{"type":"post.liked"}', '{"type":"toString"}'])(
  "ignores a message outside the contract: %s",
  async (data) => {
    const api = mockApi(fetchMock);
    await signIn(api);
    mount(client());

    expect(() => FakeWebSocket.instances[0]!.onmessage?.({ data })).not.toThrow();
    expect(api.calls()).toHaveLength(1); // the login only: no catch-up read
  },
);

test("a close reconnects after a backoff and polls meanwhile", async () => {
  vi.useFakeTimers();
  const api = mockApi(fetchMock);
  await signIn(api);
  const queryClient = client();

  mount(queryClient);
  FakeWebSocket.instances[0]!.close();

  // Polling started by the close answers the feed even before the reconnect backoff elapses.
  api.next(page([post("p2", 2)], "c2"));
  await vi.advanceTimersByTimeAsync(20_000);
  expect(queryClient.getQueryData<Feed>(FEED_KEY)?.cursor).toBe("c2");
  expect(FakeWebSocket.instances).toHaveLength(2); // reconnected on its own, within the backoff
});

test("NEXT_PUBLIC_FEED_LIVE_WS=false never opens a socket and polls instead", async () => {
  vi.stubEnv("NEXT_PUBLIC_FEED_LIVE_WS", "false");
  vi.useFakeTimers();
  const queryClient = client();
  const api = mockApi(fetchMock);
  api.next(page([post("p2", 2)], "c2"));

  mount(queryClient);
  expect(FakeWebSocket.instances).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(queryClient.getQueryData<Feed>(FEED_KEY)?.cursor).toBe("c2");
});
