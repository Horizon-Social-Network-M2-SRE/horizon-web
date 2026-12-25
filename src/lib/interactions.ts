// Likes and comments on posts (S4-04), from the contract in horizon-backend #73.
//
// The routes are not in openapi.json yet, so the typed client cannot call them: these calls use
// fetch with the same base URL, cookie and session handling (withSession: one refresh on a 401).
// Once the contract is published, switch them to `api.PUT(...)` etc. and drop interactions-types.ts.
import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { baseUrl } from "@/lib/api/client";
import { ApiError } from "@/lib/connections";
import { type Feed, FEED_KEY, type Post } from "@/lib/feed";
import type { Comment, CommentsPage, LikeState, NewComment, PostCounts } from "@/lib/interactions-types";
import { withSession } from "@/lib/session";

/** Same limit as the API: 1 to 500 characters once trimmed, counted like posts (an emoji is one). */
export const COMMENT_MAX_LENGTH = 500;
export const commentLength = (text: string) => [...text.trim()].length;
export const COMMENTS_PAGE = 20;

export const commentsKey = (postId: string) => ["posts", postId, "comments"] as const;

/** A post as the feed keeps it: the counters may be missing while the API does not send them yet. */
type CountedPost = Post & Partial<PostCounts>;

/** The post's counters, with safe defaults for an API that does not send them yet. */
export function countsOf(post: Post): PostCounts {
  const counted = post as CountedPost;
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

/** FastAPI's 422: {"detail": "..."} or {"detail": [{"msg": "..."}]}. */
function validationDetail(body: unknown): string | undefined {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  const msg = Array.isArray(detail) ? (detail[0] as { msg?: unknown } | undefined)?.msg : undefined;
  // Pydantic prefixes the messages of custom checks with "Value error, ".
  return typeof msg === "string" ? msg.replace(/^Value error, /, "") : undefined;
}

/** One call with the session's token, answered as a Response or thrown as an InteractionError. */
async function call(method: "GET" | "PUT" | "POST" | "DELETE", path: string, body?: NewComment) {
  const what = `${method} ${path.split("?")[0]}`;
  const { response } = await withSession(async (headers) => ({
    response: await fetch(
      new Request(`${baseUrl}${path}`, {
        method,
        credentials: "include",
        headers: body ? { ...headers, "Content-Type": "application/json" } : headers,
        body: body ? JSON.stringify(body) : undefined,
      }),
    ),
  }));
  if (response.ok) return response;
  const reason = response.status === 422 ? validationDetail(await response.json().catch(() => null)) : undefined;
  throw new InteractionError(response.status, what, retryAfterSeconds(response.headers.get("Retry-After")), reason);
}

const postPath = (postId: string) => `/posts/${encodeURIComponent(postId)}`;

/** Like (true) or unlike (false). Both are idempotent: the answer is the post's state after it. */
export async function setLike(postId: string, liked: boolean): Promise<LikeState> {
  const response = await call(liked ? "PUT" : "DELETE", `${postPath(postId)}/like`);
  return (await response.json()) as LikeState;
}

/** One page of a post's comments, oldest first. */
export async function fetchComments(postId: string, cursor?: string): Promise<CommentsPage> {
  const query = new URLSearchParams({ limit: String(COMMENTS_PAGE) });
  if (cursor) query.set("cursor", cursor);
  const response = await call("GET", `${postPath(postId)}/comments?${query}`);
  return (await response.json()) as CommentsPage;
}

export async function addComment(postId: string, text: string): Promise<Comment> {
  const response = await call("POST", `${postPath(postId)}/comments`, { text: text.trim() });
  return (await response.json()) as Comment;
}

/** Only the comment's author may delete it (403 otherwise). */
export async function deleteComment(postId: string, commentId: string): Promise<void> {
  await call("DELETE", `${postPath(postId)}/comments/${encodeURIComponent(commentId)}`);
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
