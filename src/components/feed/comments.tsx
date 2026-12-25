"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { fetchMe, ME_KEY } from "@/app/(app)/profile/me";
import { fieldInput } from "@/app/(auth)/validation";
import { Avatar } from "@/components/brand/brand";
import { ApiError, fullName } from "@/lib/connections";
import {
  addComment,
  COMMENT_MAX_LENGTH,
  commentLength,
  deleteComment,
  dropComment,
  interactionMessage,
  updatePost,
} from "@/lib/interactions";
import type { Comment } from "@/lib/interactions-types";
import { useComments } from "@/lib/use-interactions";

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

const quietButton = "press min-h-11 rounded-full px-4 text-sm font-bold text-navy ring-1 ring-navy hover:bg-white";

/** One comment; mine has Delete, which asks once more before it deletes. */
function CommentRow({ postId, comment, mine, onDeleted }: { postId: string; comment: Comment; mine: boolean; onDeleted: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);
  const name = fullName(comment.author);

  const remove = useMutation({
    mutationFn: () => deleteComment(postId, comment.id),
    onSuccess: onDeleted,
    onError: (error) => {
      // Already gone (404): the list shows it as deleted, which it is.
      if (error instanceof ApiError && error.status === 404) onDeleted();
    },
  });

  // The focus follows the question: to "Delete" when it is asked, back to the first button after Cancel.
  useEffect(() => {
    if (confirming) confirmButton.current?.focus();
    else if (asked.current) deleteButton.current?.focus();
  }, [confirming]);

  function cancel() {
    asked.current = true;
    setConfirming(false);
    remove.reset();
  }

  return (
    <li className="flex gap-3 py-3 first:pt-0">
      <Avatar name={name} src={comment.author.avatarUrl} className="size-8 text-xs" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-bold break-words text-ink">{name}</span>
          <time dateTime={comment.createdAt} className="text-xs text-ink-muted">
            {dateFormat.format(new Date(comment.createdAt))}
          </time>
        </p>
        <p className="mt-1 leading-relaxed break-words whitespace-pre-line text-ink">{comment.text}</p>
        {mine && !confirming && (
          <button
            ref={deleteButton}
            type="button"
            onClick={() => setConfirming(true)}
            className="press -ml-2 mt-1 min-h-11 rounded-full px-2 text-sm font-semibold text-ink-muted hover:text-alert"
          >
            Delete<span className="sr-only"> your comment</span>
          </button>
        )}
        {mine && confirming && (
          <div
            role="group"
            aria-label="Delete your comment?"
            className="mt-2 flex flex-wrap items-center gap-2"
            onKeyDown={(event) => event.key === "Escape" && !remove.isPending && cancel()}
          >
            <p className="text-sm font-semibold text-ink">Delete this comment?</p>
            <button
              ref={confirmButton}
              type="button"
              disabled={remove.isPending}
              aria-busy={remove.isPending}
              onClick={() => remove.mutate()}
              className="press min-h-11 rounded-full bg-alert px-4 text-sm font-bold text-white disabled:opacity-60"
            >
              {remove.isPending ? "Deleting…" : "Delete"}
            </button>
            <button type="button" disabled={remove.isPending} onClick={cancel} className={quietButton}>
              Cancel
            </button>
          </div>
        )}
        {remove.isError && !(remove.error instanceof ApiError && remove.error.status === 404) && (
          <p role="alert" className="mt-1 text-sm font-semibold text-alert">
            {interactionMessage(remove.error, "delete")}
          </p>
        )}
      </div>
    </li>
  );
}

/** Write a comment: 1 to 500 characters once trimmed. The field keeps the text if it fails. */
function CommentForm({ postId, onAdded }: { postId: string; onAdded: (comment: Comment) => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: (value: string) => addComment(postId, value),
    onSuccess: (comment) => {
      onAdded(comment);
      setText("");
    },
    onError: (error) => setProblem(interactionMessage(error, "comment")),
    // The button was disabled while sending: the keyboard focus goes back to the text.
    onSettled: () => field.current?.focus(),
  });

  const length = commentLength(text);
  const over = length - COMMENT_MAX_LENGTH;
  const ids = { field: `comment-text-${postId}`, count: `comment-count-${postId}`, problem: `comment-problem-${postId}` };

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (send.isPending) return;
    const found =
      length === 0 ? "Write something first." : over > 0 ? `A comment can be at most ${COMMENT_MAX_LENGTH} characters.` : null;
    setProblem(found);
    if (found) field.current?.focus();
    else send.mutate(text);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-3">
      <label htmlFor={ids.field} className="sr-only">
        Write a comment
      </label>
      <textarea
        id={ids.field}
        ref={field}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setProblem(null);
        }}
        rows={2}
        placeholder="Write a comment…"
        readOnly={send.isPending}
        aria-invalid={problem !== null || over > 0 || undefined}
        aria-describedby={problem ? `${ids.count} ${ids.problem}` : ids.count}
        className={`${fieldInput} py-2.5`}
      />
      {problem && (
        <p id={ids.problem} role="alert" className="mt-2 text-sm font-semibold text-alert">
          {problem}
        </p>
      )}
      <div className="mt-2 flex items-center justify-between gap-4">
        <p id={ids.count} className={`text-sm tabular-nums text-ink-muted ${over > 0 ? "font-semibold text-alert" : ""}`}>
          {length} / {COMMENT_MAX_LENGTH}
          <span className="sr-only"> characters</span>
        </p>
        <button
          type="submit"
          disabled={send.isPending}
          aria-busy={send.isPending}
          className="press min-h-11 shrink-0 rounded-full bg-navy px-5 text-sm font-bold text-white hover:bg-navy-700 disabled:opacity-60"
        >
          {send.isPending ? "Sending…" : "Comment"}
        </button>
      </div>
    </form>
  );
}

/**
 * A post's comments, oldest first, 20 at a time with "Show more comments", then the form. My own
 * new comments go at the end: they are the newest, after any page not read yet.
 */
export function Comments({ postId }: { postId: string }) {
  const queryClient = useQueryClient();
  const comments = useComments(postId, true);
  // Who I am, to offer Delete on my own comments only (the API refuses the others with a 403).
  const me = useQuery({ queryKey: ME_KEY, queryFn: fetchMe, retry: false, staleTime: 5 * 60_000 });
  const [added, setAdded] = useState<Comment[]>([]);

  const loaded = comments.data?.pages.flatMap((page) => page.items) ?? [];
  const loadedIds = new Set(loaded.map((comment) => comment.id));
  const mineNotLoaded = added.filter((comment) => !loadedIds.has(comment.id));

  function handleAdded(comment: Comment) {
    setAdded((list) => [...list, comment]);
    updatePost(queryClient, postId, ({ commentCount }) => ({ commentCount: commentCount + 1 }));
  }

  function handleDeleted(commentId: string) {
    dropComment(queryClient, postId, commentId);
    setAdded((list) => list.filter((comment) => comment.id !== commentId));
    updatePost(queryClient, postId, ({ commentCount }) => ({ commentCount: Math.max(0, commentCount - 1) }));
  }

  const row = (comment: Comment) => (
    <CommentRow
      key={comment.id}
      postId={postId}
      comment={comment}
      mine={me.data?.id === comment.author.id}
      onDeleted={() => handleDeleted(comment.id)}
    />
  );

  return (
    <section id={`comments-${postId}`} aria-label="Comments" className="mt-3 rounded-xl bg-navy-50 p-3 ring-1 ring-line sm:p-4">
      {comments.isPending && (
        <p role="status" className="text-sm text-ink-muted">
          Loading comments…
        </p>
      )}
      {comments.isError && !comments.data && (
        <div>
          <p role="alert" className="text-sm font-semibold text-alert">
            {interactionMessage(comments.error, "load")}
          </p>
          <button type="button" onClick={() => comments.refetch()} className={`${quietButton} mt-2`}>
            Try again
          </button>
        </div>
      )}
      {comments.data && loaded.length === 0 && mineNotLoaded.length === 0 && (
        <p className="text-sm text-ink-muted">No comments yet. Write the first one.</p>
      )}
      {loaded.length > 0 && <ol className="divide-y divide-line">{loaded.map(row)}</ol>}
      {comments.hasNextPage && (
        <div className="mt-2">
          <button
            type="button"
            disabled={comments.isFetchingNextPage}
            aria-busy={comments.isFetchingNextPage}
            onClick={() => comments.fetchNextPage()}
            className={`${quietButton} disabled:opacity-60`}
          >
            {comments.isFetchingNextPage ? "Loading…" : "Show more comments"}
          </button>
          {comments.isFetchNextPageError && (
            <p role="alert" className="mt-2 text-sm font-semibold text-alert">
              {interactionMessage(comments.error, "load")}
            </p>
          )}
        </div>
      )}
      {mineNotLoaded.length > 0 && <ol className="mt-2 divide-y divide-line">{mineNotLoaded.map(row)}</ol>}
      <CommentForm postId={postId} onAdded={handleAdded} />
    </section>
  );
}
