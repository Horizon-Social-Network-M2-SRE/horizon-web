"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { fieldInput, fieldLabel } from "@/app/(auth)/validation";
import { Panel } from "@/components/ui/panel";
import { WaitNotice } from "@/components/ui/wait-notice";
import { addToFeed, POST_MAX_LENGTH, postLength, publish, PublishError } from "@/lib/feed";
import { useWait } from "@/lib/use-wait";

// A 429: the API counts a person's posts, comments and shares together.
const TOO_MANY_POSTS = {
  reason: "Too many posts, comments or shares in a short time. Your text is still here.",
  next: "You can post again",
  done: "You can post again now.",
};

/** What to tell the author when the post was not published. The text stays in the field. */
function publishMessage(error: Error): string {
  if (!(error instanceof PublishError)) {
    return "We could not reach Horizon. Your post was not published: check your connection and press Post again.";
  }
  if (error.status === 422 && error.detail) return `Your post was refused: ${error.detail}`;
  if (error.status === 503) {
    return "Horizon is busy right now. Your post was not published: please press Post again in a moment.";
  }
  return "Your post could not be published. Please try again.";
}

/** Write a plain-text post. Once published it is at the top of the feed, and the field is ready for the next one. */
export function CreatePost() {
  const queryClient = useQueryClient();
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const { wait, waiting, start, clear } = useWait();

  const post = useMutation({
    mutationFn: publish,
    onSuccess: (published) => {
      addToFeed(queryClient, published);
      setText("");
    },
    onError: (error) => {
      if (error instanceof PublishError && error.retryAfter) return start(error.retryAfter, TOO_MANY_POSTS);
      setProblem(publishMessage(error));
    },
    // The button was disabled while sending, so the keyboard focus was lost: back to the text.
    onSettled: () => field.current?.focus(),
  });

  const length = postLength(text);
  const over = length - POST_MAX_LENGTH;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (post.isPending || waiting) return;
    clear();
    const found =
      length === 0 ? "Write something first." : over > 0 ? `A post can be at most ${POST_MAX_LENGTH} characters.` : null;
    setProblem(found);
    if (found) field.current?.focus();
    else post.mutate(text);
  }

  return (
    <Panel className="p-5 sm:p-6">
      <form onSubmit={handleSubmit} noValidate>
        <label htmlFor="post-text" className={fieldLabel}>
          Write a post
        </label>
        <textarea
          id="post-text"
          ref={field}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setProblem(null);
          }}
          rows={3}
          readOnly={post.isPending}
          aria-invalid={problem !== null || over > 0 || undefined}
          aria-describedby={problem ? "post-count post-problem" : "post-count"}
          className={`${fieldInput} py-3`}
        />
        {problem && (
          <p
            id="post-problem"
            role="alert"
            className="mt-3 rounded-xl bg-alert/8 px-4 py-3 text-sm font-semibold text-alert ring-1 ring-alert/25"
          >
            {problem}
          </p>
        )}
        {wait && (
          <div className="mt-3">
            <WaitNotice wait={wait} />
          </div>
        )}
        <div className="mt-3 flex items-center justify-between gap-4">
          <div className="text-sm text-ink-muted">
            <p id="post-count" className={`tabular-nums ${over > 0 ? "font-semibold text-alert" : ""}`}>
              {length} / {POST_MAX_LENGTH}
              <span className="sr-only"> characters</span>
            </p>
            {/* Always there, so a screen reader hears the text when it appears. */}
            <p role="status">{post.isSuccess && text === "" ? "Your post is published." : ""}</p>
          </div>
          <button
            type="submit"
            disabled={post.isPending || waiting}
            aria-busy={post.isPending}
            className="press min-h-11 shrink-0 rounded-full bg-gold px-6 font-bold text-navy-950 hover:bg-gold-200 disabled:opacity-60"
          >
            {post.isPending ? "Posting…" : "Post"}
          </button>
        </div>
      </form>
    </Panel>
  );
}
