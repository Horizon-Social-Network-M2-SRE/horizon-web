// Calls to the feed and posts routes (S3-01, S3-03), and the feed kept in the query cache.
import type { QueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { ApiError } from "@/lib/connections";
import { rateLimitWait } from "@/lib/rate-limit";
import { withSession } from "@/lib/session";

export type Post = components["schemas"]["Post"];

/**
 * What the pages keep: the posts, newest first, the `limit` they were read with, if a longer read
 * can help, and the API's `cursor` (S3-08): pass it back as `since` to read only what is newer,
 * after a live update's nudge or a reconnect.
 */
export type Feed = { posts: Post[]; limit: number; canShowMore: boolean; cursor: string | null };

export const FEED_KEY = ["feed"] as const;

/** The API has no cursor for older posts: "Show more" reads a longer list, up to the most it gives. */
export const FIRST_LIMIT = 20;
export const MAX_LIMIT = 50;

/** Same limit as the API (PostText), counted as it does: trimmed, in characters (an emoji is one). */
export const POST_MAX_LENGTH = 1000;
export const postLength = (text: string) => [...text.trim()].length;

/** A post the API did not take. `detail` is its reason, when it gives one; `retryAfter` the seconds to wait after a 429. */
export class PublishError extends ApiError {
  constructor(
    status: number,
    readonly detail?: string,
    readonly retryAfter?: number,
  ) {
    super(status, "POST /posts");
  }
}

/** Publish a plain-text post. Returns it as the feed shows it, author included. */
export async function publish(text: string): Promise<Post> {
  const { data, error, response } = await withSession((headers) =>
    api.POST("/posts", { body: { text: text.trim() }, headers }),
  );
  if (!data) {
    const detail = error?.detail;
    const reason = typeof detail === "string" ? detail : detail?.[0]?.msg;
    throw new PublishError(response.status, reason, rateLimitWait(response));
  }
  return data;
}

/** The newest `limit` posts of the caller and their connections, or, with `since`, only the newer ones. */
async function fetchFeed(limit: number, since?: string) {
  const { data, response } = await withSession((headers) =>
    api.GET("/feed", { params: { query: since ? { limit, since } : { limit } }, headers }),
  );
  if (!data) throw new ApiError(response.status, "GET /feed");
  return data;
}

const time = (post: Post) => Date.parse(post.createdAt);

/**
 * Read the feed with `limit`, keeping the posts just published here that the answer does not have
 * yet: the API adds a post to the feeds shortly after it answers POST /posts.
 */
export async function readFeed(client: QueryClient, limit: number): Promise<Feed> {
  const { items, cursor } = await fetchFeed(limit);
  const newest = items.length > 0 ? time(items[0]) : -Infinity;
  const ids = new Set(items.map((post) => post.id));
  // Read after the answer, so a post published while it was on its way is kept too.
  const known = client.getQueryData<Feed>(FEED_KEY)?.posts ?? [];
  const waiting = known.filter((post) => !ids.has(post.id) && time(post) >= newest);
  return { posts: [...waiting, ...items], limit, canShowMore: items.length >= limit && limit < MAX_LIMIT, cursor };
}

/** Put a post just published at the top of the feed. */
export function addToFeed(client: QueryClient, post: Post): void {
  const feed = client.getQueryData<Feed>(FEED_KEY);
  client.setQueryData<Feed>(FEED_KEY, {
    posts: [post, ...(feed?.posts ?? [])],
    limit: feed?.limit ?? FIRST_LIMIT,
    canShowMore: feed?.canShowMore ?? false,
    cursor: feed?.cursor ?? null,
  });
  // The feed was still loading, or had failed: read the rest.
  if (!feed) void client.invalidateQueries({ queryKey: FEED_KEY });
}

/**
 * Catch up after a live nudge or a reconnect (S3-08): posts newer than `since` (a previous
 * `cursor`), merged at the top, deduplicated (a retried fan-out can nudge twice for the same
 * post). One page (`MAX_LIMIT`) is read; a backlog beyond that still catches up at the feed's own
 * rebuild, same as any other gap the API already tolerates (S3-03).
 */
export async function catchUpFeed(client: QueryClient, since: string): Promise<void> {
  const { items, cursor } = await fetchFeed(MAX_LIMIT, since);
  const feed = client.getQueryData<Feed>(FEED_KEY);
  if (items.length === 0) return; // nothing newer: leave the cursor as it is
  const known = new Set(feed?.posts.map((post) => post.id));
  const fresh = items.filter((post) => !known.has(post.id));
  client.setQueryData<Feed>(FEED_KEY, {
    posts: [...fresh, ...(feed?.posts ?? [])],
    limit: feed?.limit ?? FIRST_LIMIT,
    canShowMore: feed?.canShowMore ?? false,
    cursor,
  });
}
