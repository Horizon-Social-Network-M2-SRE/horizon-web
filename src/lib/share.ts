// Share as a simple repost (S4-05, horizon-backend #76).
import type { QueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/connections";
import { addToFeed, type Feed, FEED_KEY, type Post } from "@/lib/feed";
import { withSession } from "@/lib/session";

/** Share a post. The API answers with the repost: a new one (201) or the one already made (200). */
export async function sharePost(postId: string): Promise<Post> {
  const { data, response } = await withSession((headers) =>
    api.POST("/posts/{post_id}/share", { params: { path: { post_id: postId } }, headers }),
  );
  if (!data) throw new ApiError(response.status, "POST /posts/{id}/share");
  return data;
}

/** Put a repost at the top of the feed, unless it is already there. */
export function addRepost(client: QueryClient, repost: Post): void {
  if (client.getQueryData<Feed>(FEED_KEY)?.posts.some((post) => post.id === repost.id)) return;
  addToFeed(client, repost);
}

export function shareMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "We could not reach Horizon. Check your connection and try again.";
  // A repost whose original the caller may not read: a post travels one hop, no further.
  if (error.status === 403) return "Only the author's connections can share this post.";
  if (error.status === 404) return "This post is no longer available.";
  if (error.status === 429) return "Too many requests in a short time. Please wait a moment and try again.";
  return "Your post was not shared. Please try again.";
}
