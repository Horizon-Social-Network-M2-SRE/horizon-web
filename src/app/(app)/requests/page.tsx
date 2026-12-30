"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PeopleList } from "@/components/people/people-list";
import { PageHeading } from "@/components/ui/page-heading";
import { PersonRow } from "@/components/ui/person-row";
import {
  ApiError,
  answerRequest,
  type ConnectionsPage,
  detail,
  fetchConnections,
  fetchRequests,
  fullName,
} from "@/lib/connections";

type Item = ConnectionsPage["items"][number];

/** The tabs, and the `?tab=` value of each: the pending requests both ways, and the accepted links. */
type Tab = "received" | "sent" | "connections";
const TABS: { tab: Tab; label: string }[] = [
  { tab: "received", label: "Received" },
  { tab: "sent", label: "Sent" },
  { tab: "connections", label: "Connections" },
];
const isTab = (value: string | null): value is Tab => TABS.some((t) => t.tab === value);

const EMPTY: Record<Tab, { title: string; text: React.ReactNode }> = {
  received: { title: "No request to answer.", text: "When someone asks to connect, you can accept or reject it here." },
  sent: { title: "No request waiting.", text: "The requests you send from People wait here until the other person answers." },
  connections: {
    title: "No connections yet.",
    text: (
      <>
        Once connected, their posts reach your feed and yours reach theirs.{" "}
        <Link href="/people" className="font-bold text-navy underline underline-offset-4">
          Find people to connect with
        </Link>
      </>
    ),
  },
};

// Same rule as the profile and search pages: retry only what may pass a moment later, twice at most.
// Never a 429: sent again before its Retry-After, it would only be refused again.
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

/** Someone the caller is connected with: nothing to press. */
function ConnectionRow({ item }: { item: Item }) {
  return (
    <PersonRow name={fullName(item.user)} type={item.user.userType} detail={detail(item.user)} avatarUrl={item.user.avatarUrl} />
  );
}

const ROW: Record<Tab, (props: { item: Item }) => React.ReactNode> = {
  received: ReceivedRow,
  sent: SentRow,
  connections: ConnectionRow,
};

function RequestsTabs() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const asked = searchParams.get("tab");
  const tab: Tab = isTab(asked) ? asked : "received";

  const list = useInfiniteQuery({
    // Under ["connections"]: an Accept refreshes the Connections tab too.
    queryKey: tab === "connections" ? ["connections", "list"] : ["connections", "requests", tab],
    queryFn: ({ pageParam }) => (tab === "connections" ? fetchConnections(pageParam) : fetchRequests(tab, pageParam)),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: retryable,
  });
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  const status = list.isPending ? "loading" : list.isError ? "error" : items.length === 0 ? "empty" : "ready";
  const Row = ROW[tab];

  // The tab is in the address (?tab=connections), so it can be linked to and survives a reload.
  const show = (next: Tab) => router.replace(next === "received" ? pathname : `${pathname}?tab=${next}`, { scroll: false });

  return (
    <>
      <div role="group" aria-label="Which list" className="mt-6 flex flex-wrap gap-2">
        {TABS.map(({ tab: value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => show(value)}
            className={`press min-h-11 rounded-full px-5 font-bold ${tab === value ? "bg-navy text-white" : "text-navy ring-1 ring-navy"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-6">
        <PeopleList
          status={status}
          emptyTitle={EMPTY[tab].title}
          emptyText={EMPTY[tab].text}
          hasMore={list.hasNextPage}
          loadingMore={list.isFetchingNextPage}
          onRetry={() => list.refetch()}
          onShowMore={() => list.fetchNextPage()}
        >
          {items.map((item) => (
            <Row key={item.id} item={item} />
          ))}
        </PeopleList>
      </div>
    </>
  );
}

export default function RequestsPage() {
  return (
    <section aria-labelledby="requests-title">
      <PageHeading id="requests-title">Requests</PageHeading>
      {/* useSearchParams needs a Suspense boundary: the static shell renders the heading only. */}
      <Suspense fallback={null}>
        <RequestsTabs />
      </Suspense>
    </section>
  );
}
