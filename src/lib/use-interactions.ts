"use client";
// TanStack Query hooks for likes and comments (S4-04). The counters live on the posts of the
// cached feed (FEED_KEY); the comments of a post in their own paged query.
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { ApiError } from "@/lib/connections";
import { FEED_KEY } from "@/lib/feed";
import { cachedCounts, commentsKey, fetchComments, setLike, updatePost } from "@/lib/interactions";

// Same rule as the other lists: retry only what may pass a moment later, twice at most.
const retryable = (failures: number, error: Error) =>
  failures < 2 && (!(error instanceof ApiError) || [502, 503, 504].includes(error.status));

/**
 * Like and unlike one post. The heart and the count change at once, and go back to what they were
 * if the API refuses. A click while a request is on its way is ignored: one logical change at a
 * time (the API is idempotent, so a repeat would be harmless, but it would not undo the first).
 */
export function useLike(postId: string) {
  const client = useQueryClient();
  const sending = useRef(false);

  const mutation = useMutation({
    mutationFn: (liked: boolean) => setLike(postId, liked),
    onMutate: async (liked: boolean) => {
      // A feed read on its way would put the old counters back over the new ones.
      await client.cancelQueries({ queryKey: FEED_KEY });
      const before = cachedCounts(client, postId);
      updatePost(client, postId, ({ likeCount, likedByMe }) => ({
        likedByMe: liked,
        likeCount: Math.max(0, likeCount + (liked === likedByMe ? 0 : liked ? 1 : -1)),
      }));
      return { before };
    },
    onError: (_error, _liked, context) => {
      const before = context?.before;
      if (before) updatePost(client, postId, () => ({ likeCount: before.likeCount, likedByMe: before.likedByMe }));
    },
    // The API's own count: other people may have liked it meanwhile.
    onSuccess: (state) => updatePost(client, postId, () => state),
    onSettled: () => {
      sending.current = false;
    },
  });

  function toggle() {
    if (sending.current) return;
    const counts = cachedCounts(client, postId);
    if (!counts) return;
    sending.current = true;
    mutation.mutate(!counts.likedByMe);
  }

  return { toggle, error: mutation.error, sending: mutation.isPending };
}

/** A post's comments, oldest first, one page of 20 at a time; read only while `enabled`. */
export function useComments(postId: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: commentsKey(postId),
    queryFn: ({ pageParam }) => fetchComments(postId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
    retry: retryable,
  });
}
