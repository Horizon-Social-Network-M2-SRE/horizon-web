"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { PeopleList } from "@/components/people/people-list";
import { PageHeading } from "@/components/ui/page-heading";
import { PersonRow } from "@/components/ui/person-row";
import { ApiError, answerRequest, detail, type Direction, fetchRequests, fullName } from "@/lib/connections";

type Item = Awaited<ReturnType<typeof fetchRequests>>["items"][number];

const TABS: { direction: Direction; label: string }[] = [
  { direction: "received", label: "Received" },
  { direction: "sent", label: "Sent" },
];

// Same rule as the profile and search pages: retry only what may pass a moment later, twice at most.
const retryable = (failures: number, error: Error) =>
  failures < 2 && (!(error instanceof ApiError) || [502, 503, 504].includes(error.status));

/** A received request with Accept and Reject: both lock while one answer is on its way. */
function ReceivedRow({ item }: { item: Item }) {
  const queryClient = useQueryClient();
  const name = fullName(item.user);
  const answer = useMutation({
    mutationFn: (accept: boolean) => answerRequest(item.id, accept),
    // The answered request leaves the list; a 409 (answered elsewhere) leaves it too.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["connections"] }),
        // People results still say "Answer" for this person until they are read again.
        queryClient.invalidateQueries({ queryKey: ["users", "search"] }),
      ]),
  });
  const busy = answer.isPending;
  return (
    <PersonRow
      name={name}
      type={item.user.userType}
      detail={detail(item.user)}
      avatarUrl={item.user.avatarUrl}
      actionBelow
      action={
        <div className="flex flex-col gap-1 sm:items-end">
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => answer.mutate(true)}
              aria-label={`Accept the request of ${name}`}
              className="press min-h-11 rounded-full bg-gold px-4 text-sm font-bold text-navy-950 disabled:opacity-60"
            >
              Accept
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => answer.mutate(false)}
              aria-label={`Reject the request of ${name}`}
              className="press min-h-11 rounded-full px-4 text-sm font-bold text-navy ring-1 ring-navy disabled:opacity-60"
            >
              Reject
            </button>
          </div>
          {answer.isError ? (
            <p role="alert" className="text-sm font-bold text-alert">
              Could not answer. Try again.
            </p>
          ) : null}
        </div>
      }
    />
  );
}

/** A request the caller sent: nothing to press, only its state. */
function SentRow({ item }: { item: Item }) {
  const name = fullName(item.user);
  return (
    <PersonRow
      name={name}
      type={item.user.userType}
      detail={detail(item.user)}
      avatarUrl={item.user.avatarUrl}
      action={
        <span role="status" className="inline-flex min-h-11 items-center rounded-full bg-navy-100 px-4 text-sm font-bold text-navy">
          Waiting<span className="sr-only"> for {name}</span>
        </span>
      }
    />
  );
}

export default function RequestsPage() {
  const [direction, setDirection] = useState<Direction>("received");
  const requests = useInfiniteQuery({
    queryKey: ["connections", "requests", direction],
    queryFn: ({ pageParam }) => fetchRequests(direction, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: retryable,
  });
  const items = requests.data?.pages.flatMap((page) => page.items) ?? [];
  const status = requests.isPending ? "loading" : requests.isError ? "error" : items.length === 0 ? "empty" : "ready";
  const Row = direction === "received" ? ReceivedRow : SentRow;

  return (
    <section aria-labelledby="requests-title">
      <PageHeading id="requests-title">Requests</PageHeading>
      <div role="group" aria-label="Which requests" className="mt-6 flex gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.direction}
            type="button"
            aria-pressed={direction === tab.direction}
            onClick={() => setDirection(tab.direction)}
            className={`press min-h-11 rounded-full px-5 font-bold ${
              direction === tab.direction ? "bg-navy text-white" : "text-navy ring-1 ring-navy"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="mt-6">
        <PeopleList
          status={status}
          emptyTitle={direction === "received" ? "No request to answer." : "No request waiting."}
          emptyText={
            direction === "received"
              ? "When someone asks to connect, you can accept or reject it here."
              : "The requests you send from People wait here until the other person answers."
          }
          hasMore={requests.hasNextPage}
          loadingMore={requests.isFetchingNextPage}
          onRetry={() => requests.refetch()}
          onShowMore={() => requests.fetchNextPage()}
        >
          {items.map((item) => (
            <Row key={item.id} item={item} />
          ))}
        </PeopleList>
      </div>
    </section>
  );
}
