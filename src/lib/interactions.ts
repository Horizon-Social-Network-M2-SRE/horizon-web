// Likes and comments on posts (S4-04), through the typed client generated from the backend
// contract (horizon-backend #73). Every call goes through withSession: one refresh on a 401.
import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { ApiError } from "@/lib/connections";
import { type Feed, FEED_KEY, type Post } from "@/lib/feed";
import { withSession } from "@/lib/session";

export type Comment = components["schemas"]["Comment"];
export type CommentsPage = components["schemas"]["CommentsPage"];
export type LikeState = components["schemas"]["LikeState"];
/** The counters of a post: how many likes and comments, and whether I like it. */
export type PostCounts = Pick<Post, "likeCount" | "commentCount" | "likedByMe">;

/** Same limit as the API: 1 to 500 characters once trimmed, counted like posts (an emoji is one). */
export const COMMENT_MAX_LENGTH = 500;
export const commentLength = (text: string) => [...text.trim()].length;
export const COMMENTS_PAGE = 20;

export const commentsKey = (postId: string) => ["posts", postId, "comments"] as const;

/**
 * The post's counters. The contract always sends them; the defaults keep the feed working against
 * an API deployed before #73, which does not.
 */
export function countsOf(post: Post): PostCounts {
  const counted = post as Partial<PostCounts>;
  return {
    likeCount: counted.likeCount ?? 0,
    commentCount: counted.commentCount ?? 0,
    likedByMe: counted.likedByMe ?? false,
  };
}

/**
 * The API refused, or could not do it now. `retryAfter` (seconds) comes with a 429, when the API
 * says how long to wait; `detail` with a 422, the reason to show under the field.
 */
export class InteractionError extends ApiError {
  constructor(
    status: number,
    what: string,
    readonly retryAfter?: number,
    readonly detail?: string,
  ) {
    super(status, what);
    this.name = "InteractionError";
  }
}

/** Retry-After in seconds: either a number of seconds or an HTTP date. */
export function retryAfterSeconds(header: string | null, now = Date.now()): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (header.trim() !== "" && Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const at = Date.parse(header);
  return Number.isNaN(at) ? undefined : Math.max(0, Math.ceil((at - now) / 1000));
}

/** FastAPI's 422 (HTTPValidationError): {"detail": [{"msg": "..."}]}, or {"detail": "..."}. */
function validationDetail(body: unknown): string | undefined {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  const msg = Array.isArray(detail) ? (detail[0] as { msg?: unknown } | undefined)?.msg : undefined;
  // Pydantic prefixes the messages of custom checks with "Value error, ".
  return typeof msg === "string" ? msg.replace(/^Value error, /, "") : undefined;
}

/** The InteractionError for an answer that was not a success. */
function refusal(response: Response, error: unknown, what: string): InteractionError {
  const reason = response.status === 422 ? validationDetail(error) : undefined;
  return new InteractionError(response.status, what, retryAfterSeconds(response.headers.get("Retry-After")), reason);
}

/** Like (true) or unlike (false). Both are idempotent: the answer is the post's state after it. */
export async function setLike(postId: string, liked: boolean): Promise<LikeState> {
  const options = { params: { path: { post_id: postId } } };
  const { data, error, response } = await withSession((headers) =>
    liked
      ? api.PUT("/posts/{post_id}/like", { ...options, headers })
      : api.DELETE("/posts/{post_id}/like", { ...options, headers }),
  );
  if (!data) throw refusal(response, error, `${liked ? "PUT" : "DELETE"} /posts/{post_id}/like`);
  return data;
}

/** One page of a post's comments, oldest first. */
export async function fetchComments(postId: string, cursor?: string): Promise<CommentsPage> {
  const { data, error, response } = await withSession((headers) =>
    api.GET("/posts/{post_id}/comments", {
      params: { path: { post_id: postId }, query: cursor ? { limit: COMMENTS_PAGE, cursor } : { limit: COMMENTS_PAGE } },
      headers,
    }),
  );
  if (!data) throw refusal(response, error, "GET /posts/{post_id}/comments");
  return data;
}

export async function addComment(postId: string, text: string): Promise<Comment> {
  const { data, error, response } = await withSession((headers) =>
    api.POST("/posts/{post_id}/comments", { params: { path: { post_id: postId } }, body: { text: text.trim() }, headers }),
  );
  if (!data) throw refusal(response, error, "POST /posts/{post_id}/comments");
  return data;
}

/** Only the comment's author may delete it (403 otherwise). */
export async function deleteComment(postId: string, commentId: string): Promise<void> {
  const { error, response } = await withSession((headers) =>
    api.DELETE("/posts/{post_id}/comments/{comment_id}", {
      params: { path: { post_id: postId, comment_id: commentId } },
      headers,
    }),
  );
  if (!response.ok) throw refusal(response, error, "DELETE /posts/{post_id}/comments/{comment_id}");
}

/** Change one post of the cached feed; the rest of the feed is left as it is. */
export function updatePost(client: QueryClient, postId: string, change: (counts: PostCounts) => Partial<PostCounts>) {
  client.setQueryData<Feed>(FEED_KEY, (feed) =>
    feed && {
      ...feed,
      posts: feed.posts.map((post) => (post.id === postId ? { ...post, ...change(countsOf(post)) } : post)),
    },
  );
}

/** The cached post's counters, or null when the post is not in the feed (any more). */
export function cachedCounts(client: QueryClient, postId: string): PostCounts | null {
  const post = client.getQueryData<Feed>(FEED_KEY)?.posts.find((item) => item.id === postId);
  return post ? countsOf(post) : null;
}

/** Remove a deleted comment from the pages already read. */
export function dropComment(client: QueryClient, postId: string, commentId: string) {
  client.setQueryData<InfiniteData<CommentsPage, string | undefined>>(commentsKey(postId), (data) =>
    data && {
      ...data,
      pages: data.pages.map((page) => ({ ...page, items: page.items.filter((comment) => comment.id !== commentId) })),
    },
  );
}

export type InteractionAction = "like" | "load" | "comment" | "delete";

const FAILED: Record<InteractionAction, string> = {
  like: "Your like was not saved. Please try again.",
  load: "We could not load the comments.",
  comment: "Your comment was not sent. Please try again.",
  delete: "Your comment was not deleted. Please try again.",
};

/** What to tell the person when a like or a comment did not go through. */
export function interactionMessage(error: unknown, action: InteractionAction): string {
  if (!(error instanceof ApiError)) return "We could not reach Horizon. Check your connection and try again.";
  const { status } = error;
  const retryAfter = error instanceof InteractionError ? error.retryAfter : undefined;
  if (status === 429) {
    const wait = retryAfter === undefined ? "a moment" : `${retryAfter} ${retryAfter === 1 ? "second" : "seconds"}`;
    return `Too many requests in a short time. Please wait ${wait} and try again.`;
  }
  if (status === 401) return "Your session has ended. Please sign in again.";
  if (status === 404) return action === "delete" ? "This comment was already deleted." : "This post is no longer available.";
  if (status === 403) return "You can only delete your own comments.";
  if (status === 422 && action === "comment") {
    const detail = error instanceof InteractionError ? error.detail : undefined;
    return detail ? `Your comment was refused: ${detail}` : "Your comment was refused.";
  }
  if (status === 503) return "Horizon is busy right now. Please try again in a moment.";
  return FAILED[action];
}
