// Share as a simple repost (S4-05), from the contract proposed in horizon-backend #76.
//
// TEMPORARY: the route and `sharedFrom` are not in openapi.json yet. Once they are, regenerate the
// client, use `api.POST("/posts/{post_id}/share")` and take the types from the schema.
import type { QueryClient } from "@tanstack/react-query";
import { baseUrl } from "@/lib/api/client";
import { ApiError } from "@/lib/connections";
import { addToFeed, type Feed, FEED_KEY, type Post } from "@/lib/feed";
import { withSession } from "@/lib/session";

/** A post as the API will send it: a repost carries the original in `sharedFrom`. */
export type SharedPost = Post & { sharedFrom?: Post | null };

/** Share a post. The API answers with the repost: a new one (201) or the one already made (200). */
export async function sharePost(postId: string): Promise<SharedPost> {
  const { response } = await withSession(async (headers) => ({
    response: await fetch(
      new Request(`${baseUrl}/posts/${encodeURIComponent(postId)}/share`, {
        method: "POST",
        credentials: "include",
        headers,
      }),
    ),
  }));
  if (!response.ok) throw new ApiError(response.status, "POST /posts/{id}/share");
  return (await response.json()) as SharedPost;
}

/** Put a repost at the top of the feed, unless it is already there. */
export function addRepost(client: QueryClient, repost: SharedPost): void {
  if (client.getQueryData<Feed>(FEED_KEY)?.posts.some((post) => post.id === repost.id)) return;
  addToFeed(client, repost);
}

export function shareMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "We could not reach Horizon. Check your connection and try again.";
  if (error.status === 404) return "This post is no longer available.";
  if (error.status === 429) return "Too many requests in a short time. Please wait a moment and try again.";
  return "Your post was not shared. Please try again.";
}
