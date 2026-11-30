"use client";

import { useEffect, useState } from "react";
import { Avatar } from "@/components/brand/brand";
import { CommentIcon, HeartIcon, ShareIcon } from "@/components/brand/icons";
import { ROLE_FIELD, ROLE_LABEL } from "@/components/brand/roles";
import { INCOMING, POSTS, type Post } from "./examples";

const ARRIVAL_MS = 6500;

function ago(minutes: number) {
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h`;
}

function PostRow({ post, fresh }: { post: Post; fresh: boolean }) {
  const [liked, setLiked] = useState(false);
  const role = `${ROLE_LABEL[post.author.type]}, ${ROLE_FIELD[post.author.type].label.toLowerCase()}: ${post.author.field}`;
  return (
    <li className={`px-5 py-5 sm:px-6 ${fresh ? "post-in" : ""}`}>
      <div className="flex gap-3.5">
        <Avatar name={post.author.name} className="h-11 w-11" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-bold text-ink">{post.author.name}</span>
            <span className="text-sm text-ink-muted">{ago(post.minutes)}</span>
          </p>
          <p className="truncate text-sm text-ink-muted">{role}</p>
          <p className="mt-2.5 max-w-[60ch] text-[15px] leading-relaxed text-ink">{post.text}</p>
          <div className="mt-3 flex gap-1 text-sm font-semibold text-ink-muted">
            <button
              type="button"
              aria-pressed={liked}
              onClick={() => setLiked((value) => !value)}
              className={`press -ml-2 inline-flex min-h-10 items-center gap-1.5 rounded-full px-2.5 hover:bg-navy-50 ${liked ? "text-[#c2185b]" : ""}`}
            >
              <HeartIcon filled={liked} className="h-[18px] w-[18px]" />
              <span className="tabular-nums">{post.likes + (liked ? 1 : 0)}</span>
              <span className="sr-only">likes, like this post</span>
            </button>
            <span className="inline-flex min-h-10 items-center gap-1.5 px-2.5">
              <CommentIcon className="h-[18px] w-[18px]" />
              <span className="tabular-nums">{post.comments}</span>
              <span className="sr-only">comments</span>
            </span>
            <span className="inline-flex min-h-10 items-center gap-1.5 px-2.5">
              <ShareIcon className="h-[18px] w-[18px]" />
              <span className="tabular-nums">{post.shares}</span>
              <span className="sr-only">shares</span>
            </span>
          </div>
        </div>
      </div>
    </li>
  );
}

/**
 * An example feed: plain-text posts with likes, comments and shares. A new post arrives every few
 * seconds while the tab is visible, to show posts reaching the feed in near real time.
 * Static with reduced motion.
 */
export function FeedDemo() {
  const [posts, setPosts] = useState<Post[]>(POSTS);
  const [freshId, setFreshId] = useState<number | null>(null);

  useEffect(() => {
    if (typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let next = 0;
    const timer = window.setInterval(() => {
      if (document.hidden || next >= INCOMING.length) return;
      const id = 100 + next;
      const arriving = { ...INCOMING[next], id };
      next += 1;
      setPosts((current) => [arriving, ...current.map((post) => ({ ...post, minutes: post.minutes + 1 }))].slice(0, 4));
      setFreshId(id);
    }, ARRIVAL_MS);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section aria-labelledby="feed-title" className="overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_-28px_rgba(10,49,116,0.35)] ring-1 ring-line">
      <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
        <h2 id="feed-title" className="font-bold text-ink">
          Your feed
        </h2>
        <span className="inline-flex items-center gap-2 text-sm text-ink-muted">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-gold" />
          </span>
          Live
        </span>
      </div>
      <ul className="divide-y divide-line" aria-live="polite">
        {posts.map((post) => (
          <PostRow key={post.id} post={post} fresh={post.id === freshId} />
        ))}
      </ul>
      <p className="border-t border-line px-5 py-3 text-xs text-ink-muted sm:px-6">Example feed: illustrative posts.</p>
    </section>
  );
}
