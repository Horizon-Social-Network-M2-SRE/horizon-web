"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ShareIcon } from "@/components/brand/icons";
import { fullName } from "@/lib/connections";
import type { Post } from "@/lib/feed";
import { addRepost, sharePost } from "@/lib/share";

/** The post a repost points at, quoted under the name of the person who shared it. */
export function SharedOriginal({ post, date }: { post: NonNullable<Post["sharedFrom"]>; date: string }) {
  const name = fullName(post.author);
  return (
    <figure aria-label={`Original post by ${name}`} className="mt-2.5 rounded-2xl p-4 ring-1 ring-line">
      <figcaption>
        <span className="block font-bold break-words text-ink">{name}</span>
        <time dateTime={post.createdAt} className="text-sm text-ink-muted">
          {date}
        </time>
      </figcaption>
      <p className="mt-2 max-w-[60ch] leading-relaxed break-words whitespace-pre-line text-ink">{post.text}</p>
    </figure>
  );
}

/** Share a post: the repost goes to the top of the feed. */
export function useShare(postId: string) {
  const client = useQueryClient();
  return useMutation({ mutationFn: () => sharePost(postId), onSuccess: (repost) => addRepost(client, repost) });
}

/** The share icon in the row of the heart and the comments. It has no count: the API does not send one. */
export function ShareButton({ share }: { share: ReturnType<typeof useShare> }) {
  return (
    <button
      type="button"
      title={share.isSuccess ? undefined : "Share"}
      disabled={share.isPending || share.isSuccess}
      onClick={() => share.mutate()}
      className={`press inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2.5 hover:bg-navy-50 disabled:hover:bg-transparent ${share.isSuccess ? "text-navy" : ""}`}
    >
      <ShareIcon className="size-[18px]" />
      <span className={share.isSuccess ? "" : "sr-only"}>{share.isSuccess ? "Shared" : "Share"}</span>
    </button>
  );
}
