"use client";

import { CommentIcon, HeartIcon } from "@/components/brand/icons";
import { ShareButton, useShare } from "@/components/feed/share";
import type { Post } from "@/lib/feed";
import { countsOf, interactionMessage } from "@/lib/interactions";
import { shareMessage } from "@/lib/share";
import { useLike } from "@/lib/use-interactions";

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

/**
 * Under a post: the heart with its count (pressed when I like it), the comment count, which opens
 * the post's comments, and the share icon. Same look as the example feed of the landing page.
 */
export function PostActions({
  post,
  commentsOpen,
  onToggleComments,
}: {
  post: Post;
  commentsOpen: boolean;
  onToggleComments: () => void;
}) {
  const { likeCount, commentCount, likedByMe } = countsOf(post);
  const like = useLike(post.id);
  const share = useShare(post.id);

  return (
    <>
      <div className="mt-3 flex gap-1 text-sm font-semibold text-ink-muted">
        <button
          type="button"
          aria-pressed={likedByMe}
          onClick={like.toggle}
          className={`press -ml-2.5 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2.5 hover:bg-navy-50 ${likedByMe ? "text-[#c2185b]" : ""}`}
        >
          {/* The spaces between the parts are text of their own: a screen reader joins the parts as they are. */}
          <HeartIcon filled={likedByMe} className="size-[18px]" />
          <span className="tabular-nums">{likeCount}</span>{" "}
          <span className="sr-only">{plural(likeCount, "like", "likes")}, like this post</span>
        </button>
        <button
          type="button"
          aria-expanded={commentsOpen}
          aria-controls={`comments-${post.id}`}
          onClick={onToggleComments}
          className={`press inline-flex min-h-11 items-center gap-1.5 rounded-full px-2.5 hover:bg-navy-50 ${commentsOpen ? "text-navy" : ""}`}
        >
          <CommentIcon className="size-[18px]" />
          <span className="tabular-nums">{commentCount}</span>{" "}
          <span className="sr-only">{plural(commentCount, "comment", "comments")}, show the comments</span>
        </button>
        <ShareButton share={share} />
      </div>
      {like.error && (
        <p role="alert" className="mt-1 text-sm font-semibold text-alert">
          {interactionMessage(like.error, "like")}
        </p>
      )}
      {share.isError && (
        <p role="alert" className="mt-1 text-sm font-semibold text-alert">
          {shareMessage(share.error)}
        </p>
      )}
    </>
  );
}
