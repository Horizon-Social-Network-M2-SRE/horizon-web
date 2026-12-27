"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/brand/brand";
import { Comments } from "@/components/feed/comments";
import { PostActions } from "@/components/feed/post-actions";
import { ShareButton, SharedOriginal } from "@/components/feed/share";
import { PeopleList } from "@/components/people/people-list";
import { ApiError, fullName } from "@/lib/connections";
import { useLiveFeed } from "@/lib/feed-live";
import { type Feed, FEED_KEY, FIRST_LIMIT, MAX_LIMIT, type Post, readFeed } from "@/lib/feed";
import { countsOf } from "@/lib/interactions";

// Same rule as the other pages: retry only what may pass a moment later, twice at most.
const retryable = (failures: number, error: Error) =>
  failures < 2 && (!(error instanceof ApiError) || [502, 503, 504].includes(error.status));

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

/** One post: its author, when it was published, the text with its line breaks, its likes and comments. */
function PostRow({ post }: { post: Post }) {
  const name = fullName(post.author);
  const [commentsOpen, setCommentsOpen] = useState(false);
  return (
    // tabIndex -1: "Show more" moves the focus here (the outline is drawn inside, the list clips it).
    <li id={`post-${post.id}`} tabIndex={-1} className="flex gap-3.5 border-b border-line p-5 -outline-offset-2 last:border-b-0 sm:px-6">
      <Avatar name={name} src={post.author.avatarUrl} className="size-11" />
      <div className="min-w-0 flex-1">
        <p className="font-bold break-words text-ink">{name}</p>
        {post.sharedFrom && <p className="text-sm text-ink-muted">shared a post</p>}
        <time dateTime={post.createdAt} className="text-sm text-ink-muted">
          {dateFormat.format(new Date(post.createdAt))}
        </time>
        {post.text && (
          <p className="mt-2.5 max-w-[60ch] leading-relaxed break-words whitespace-pre-line text-ink">{post.text}</p>
        )}
        {post.sharedFrom && (
          <SharedOriginal post={post.sharedFrom} date={dateFormat.format(new Date(post.sharedFrom.createdAt))} />
        )}
        <PostActions post={post} commentsOpen={commentsOpen} onToggleComments={() => setCommentsOpen((open) => !open)} />
        <ShareButton postId={post.id} />
        {commentsOpen && <Comments postId={post.id} />}
      </div>
    </li>
  );
}

/** The posts of the caller and their connections, newest first. */
export function FeedList() {
  useLiveFeed(); // S3-08: keeps FEED_KEY current without a manual refresh
  const queryClient = useQueryClient();
  // The first post that "Show more" added: the focus goes there once, as the button may be gone.
  const focusNext = useRef<string | null>(null);

  const feed = useQuery({
    queryKey: FEED_KEY,
    // A refresh keeps the length already on screen.
    queryFn: () => readFeed(queryClient, queryClient.getQueryData<Feed>(FEED_KEY)?.limit ?? FIRST_LIMIT),
    retry: retryable,
  });
  const more = useMutation({
    mutationFn: () => readFeed(queryClient, MAX_LIMIT),
    // The posts as they were when the read started: a mutation is not stopped by cancelQueries.
    onMutate: () => ({ before: new Set(queryClient.getQueryData<Feed>(FEED_KEY)?.posts) }),
    onSuccess: (read, _variables, context) => {
      const cached = queryClient.getQueryData<Feed>(FEED_KEY)?.posts ?? [];
      // A post changed since then (liked, unliked, commented) keeps its newer counters.
      const changed = new Map(cached.filter((post) => !context.before.has(post)).map((post) => [post.id, post]));
      const posts = read.posts.map((post) => {
        const newer = changed.get(post.id);
        return newer ? { ...post, ...countsOf(newer) } : post;
      });
      const longer = { ...read, posts };
      const shown = new Set(cached.map((post) => post.id));
      // The last run of posts not shown yet: newer ones may have arrived at the top meanwhile.
      const lastShown = longer.posts.findLastIndex((post) => shown.has(post.id));
      focusNext.current = longer.posts[lastShown + 1]?.id ?? null;
      queryClient.setQueryData<Feed>(FEED_KEY, longer);
    },
  });

  useEffect(() => {
    if (focusNext.current === null) return;
    document.getElementById(`post-${focusNext.current}`)?.focus();
    focusNext.current = null;
  }, [feed.data]);

  const posts = feed.data?.posts ?? [];
  // Posts already read stay on screen when a later read fails.
  const status = feed.data ? (posts.length === 0 ? "empty" : "ready") : feed.isError ? "error" : "loading";

  return (
    <>
      <PeopleList
        status={status}
        emptyTitle="Nothing here yet."
        emptyText="Your posts and those of the people you connect with will appear here."
        hasMore={feed.data?.canShowMore}
        loadingMore={more.isPending}
        onRetry={() => feed.refetch()}
        onShowMore={() => more.mutate()}
      >
        {posts.map((post) => (
          <PostRow key={post.id} post={post} />
        ))}
      </PeopleList>
      {more.isError && (
        <p role="alert" className="mt-3 text-center text-sm font-bold text-alert">
          Could not load more posts. Press Show more to try again.
        </p>
      )}
      {feed.data && feed.isError && (
        <div className="mt-4 text-center">
          <p role="alert" className="text-sm font-bold text-alert">
            The feed could not be updated.
          </p>
          <button
            type="button"
            onClick={() => feed.refetch()}
            className="press mt-2 min-h-11 rounded-full px-5 font-bold text-navy ring-1 ring-navy"
          >
            Try again
          </button>
        </div>
      )}
    </>
  );
}
