// TEMPORARY: replace with components['schemas'][...] once horizon-backend publishes the contract in
// openapi.json (backend issue #73). Written from that issue: likes and comments on a post (S4-04).
// When the schema has them, delete this file, regenerate the client (npm run api:sync, then
// npm run api:generate) and use the typed client in src/lib/interactions.ts.
import type { components } from "@/lib/api/schema";

/** Same shape as the author of a post (PostAuthor). */
export type CommentAuthor = components["schemas"]["Post"]["author"];

/** The fields #73 adds to every Post (in /feed and /posts/{id}). Optional until the API sends them. */
export type PostCounts = { likeCount: number; commentCount: number; likedByMe: boolean };

/** Answer of PUT and DELETE /posts/{postId}/like. */
export type LikeState = { likeCount: number; likedByMe: boolean };

export type Comment = { id: string; postId: string; author: CommentAuthor; text: string; createdAt: string };

/** Answer of GET /posts/{postId}/comments: oldest first, `nextCursor` null on the last page. */
export type CommentsPage = { items: Comment[]; nextCursor: string | null };

/** Body of POST /posts/{postId}/comments: 1 to 500 characters once trimmed. */
export type NewComment = { text: string };
