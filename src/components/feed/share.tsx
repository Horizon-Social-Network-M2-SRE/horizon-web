"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { fullName } from "@/lib/connections";
import type { Post } from "@/lib/feed";
import { addRepost, shareMessage, sharePost } from "@/lib/share";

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

export function ShareButton({ postId }: { postId: string }) {
  const client = useQueryClient();
  const share = useMutation({ mutationFn: () => sharePost(postId), onSuccess: (repost) => addRepost(client, repost) });

  return (
    <>
      <button
        type="button"
        disabled={share.isPending || share.isSuccess}
        onClick={() => share.mutate()}
        className="press mt-2 -ml-2.5 min-h-11 rounded-full px-2.5 text-sm font-semibold text-ink-muted hover:bg-navy-50 disabled:hover:bg-transparent"
      >
        {share.isSuccess ? "Shared" : "Share"}
      </button>
      {share.isError && (
        <p role="alert" className="mt-1 text-sm font-semibold text-alert">
          {shareMessage(share.error)}
        </p>
      )}
    </>
  );
}
