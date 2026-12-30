import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";

/**
 * The body of a people list in each situation: loading, failed (with a retry), empty, or the rows,
 * with "Show more" while there is another page. The rows are `PersonRow`s, passed as children.
 * On its own it is a white panel; `flat`, it goes inside a card that is one already.
 */
export function PeopleList({
  status,
  emptyTitle,
  emptyText,
  hasMore = false,
  loadingMore = false,
  onRetry,
  onShowMore,
  flat = false,
  label,
  children,
}: {
  status: "loading" | "error" | "empty" | "ready";
  emptyTitle: string;
  emptyText: React.ReactNode;
  hasMore?: boolean;
  loadingMore?: boolean;
  onRetry?: () => void;
  onShowMore?: () => void;
  flat?: boolean;
  /** With `flat`: what the list is, for a screen reader. */
  label?: string;
  children?: React.ReactNode;
}) {
  if (flat && status !== "ready") {
    return (
      <div className="py-6 text-center">
        {status === "loading" ? (
          <p role="status" className="text-ink-muted">
            Loading people…
          </p>
        ) : status === "error" ? (
          <>
            <p role="alert" className="font-bold text-alert">
              We could not load this list.
            </p>
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="press mt-3 min-h-11 rounded-full px-5 font-bold text-navy ring-1 ring-navy"
              >
                Try again
              </button>
            ) : null}
          </>
        ) : (
          <>
            <p className="font-bold text-ink">{emptyTitle}</p>
            <p className="mt-1 text-sm leading-relaxed text-ink-muted">{emptyText}</p>
          </>
        )}
      </div>
    );
  }
  if (status === "loading") {
    return (
      <Panel>
        <p role="status" className="p-6 text-center text-ink-muted">
          Loading…
        </p>
      </Panel>
    );
  }
  if (status === "error") {
    return (
      <Panel className="p-6 text-center sm:p-8">
        <p role="alert" className="font-bold text-alert">
          We could not load this list.
        </p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="press mt-4 inline-flex min-h-11 items-center rounded-full bg-gold px-5 font-bold text-navy-950"
          >
            Try again
          </button>
        ) : null}
      </Panel>
    );
  }
  if (status === "empty") return <EmptyState title={emptyTitle}>{emptyText}</EmptyState>;
  return (
    <div>
      {flat ? (
        <ul aria-label={label}>{children}</ul>
      ) : (
        <Panel as="ul" className="overflow-hidden">
          {children}
        </Panel>
      )}
      {hasMore ? (
        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={onShowMore}
            disabled={loadingMore}
            className="press min-h-11 rounded-full px-5 font-bold text-navy ring-1 ring-navy disabled:opacity-60"
          >
            {loadingMore ? "Loading…" : "Show more"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
