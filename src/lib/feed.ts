// Calls to the feed and posts routes (S3-01, S3-03), and the feed kept in the query cache.
import type { QueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { ApiError } from "@/lib/connections";
import { withSession } from "@/lib/session";

export type Post = components["schemas"]["Post"];

/** What the pages keep: the posts, newest first, the `limit` they were read with, and if a longer read can help. */
export type Feed = { posts: Post[]; limit: number; canShowMore: boolean };

export const FEED_KEY = ["feed"] as const;

/** The API has no cursor for older posts: "Show more" reads a longer list, up to the most it gives. */
export const FIRST_LIMIT = 20;
export const MAX_LIMIT = 50;

/** Same limit as the API (PostText), counted as it does: trimmed, in characters (an emoji is one). */
export const POST_MAX_LENGTH = 1000;
export const postLength = (text: string) => [...text.trim()].length;

/** A post the API did not take. `detail` is its reason, when it gives one. */
export class PublishError extends ApiError {
  constructor(
    status: number,
    readonly detail?: string,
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
    throw new PublishError(response.status, typeof detail === "string" ? detail : detail?.[0]?.msg);
  }
  return data;
}

/** The newest `limit` posts of the caller and their connections. */
async function fetchFeed(limit: number) {
  const { data, response } = await withSession((headers) => api.GET("/feed", { params: { query: { limit } }, headers }));
  if (!data) throw new ApiError(response.status, "GET /feed");
  return data;
}

const time = (post: Post) => Date.parse(post.createdAt);

/**
 * Read the feed with `limit`, keeping the posts just published here that the answer does not have
 * yet: the API adds a post to the feeds shortly after it answers POST /posts.
 */
export async function readFeed(client: QueryClient, limit: number): Promise<Feed> {
  const { items } = await fetchFeed(limit);
  const newest = items.length > 0 ? time(items[0]) : -Infinity;
  const ids = new Set(items.map((post) => post.id));
  // Read after the answer, so a post published while it was on its way is kept too.
  const known = client.getQueryData<Feed>(FEED_KEY)?.posts ?? [];
  const waiting = known.filter((post) => !ids.has(post.id) && time(post) >= newest);
  return { posts: [...waiting, ...items], limit, canShowMore: items.length >= limit && limit < MAX_LIMIT };
}

/** Put a post just published at the top of the feed. */
export function addToFeed(client: QueryClient, post: Post): void {
  const feed = client.getQueryData<Feed>(FEED_KEY);
  client.setQueryData<Feed>(FEED_KEY, {
    posts: [post, ...(feed?.posts ?? [])],
    limit: feed?.limit ?? FIRST_LIMIT,
    canShowMore: feed?.canShowMore ?? false,
  });
  // The feed was still loading, or had failed: read the rest.
  if (!feed) void client.invalidateQueries({ queryKey: FEED_KEY });
}
