"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { ConnectButton } from "@/components/people/connect-button";
import { PeopleList } from "@/components/people/people-list";
import { SearchField } from "@/components/people/search-field";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeading } from "@/components/ui/page-heading";
import { PersonRow } from "@/components/ui/person-row";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { getAccessToken } from "@/lib/auth";
import { detail, fullName, sendRequest } from "@/lib/connections";

type Result = components["schemas"]["SearchPage"]["items"][number];

/** One search result with its Connect slot: the caller's link, or the request being sent now. */
function ResultRow({ result }: { result: Result }) {
  const name = fullName(result);
  const queryClient = useQueryClient();
  const send = useMutation({
    mutationFn: () => sendRequest(result.id),
    // A 409 means the link changed since this page was read: read it again, the API decides the row.
    // Returned, so the button stays on "Sending…" until the new row is ready.
    onSuccess: (outcome) =>
      outcome === "exists" ? queryClient.invalidateQueries({ queryKey: ["users", "search"] }) : undefined,
  });
  let action: React.ReactNode;
  if (result.connection === "connected") {
    action = <ConnectButton state="connected" name={name} onConnect={() => {}} />;
  } else if (result.connection === "pending_sent" || send.data === "sent") {
    action = <ConnectButton state="pending" name={name} onConnect={() => {}} />;
  } else if (result.connection === "pending_received") {
    action = (
      <Link
        href="/requests"
        aria-label={`${name} asked to connect: answer in Requests`}
        className="press inline-flex min-h-11 items-center rounded-full px-4 text-sm font-bold text-navy ring-1 ring-navy"
      >
        Answer
      </Link>
    );
  } else {
    action = (
      <ConnectButton
        state={send.isPending ? "sending" : send.isError ? "error" : "idle"}
        name={name}
        onConnect={() => send.mutate()}
      />
    );
  }
  return <PersonRow name={name} type={result.userType} detail={detail(result)} avatarUrl={result.avatarUrl} action={action} />;
}

/** The API answered, but not with a page of results. */
class SearchError extends Error {
  constructor(readonly status: number) {
    super(`GET /users failed (${status})`);
  }
}

/**
 * One page of GET /users for `q`, after `cursor`. A 422 means `q` cannot be searched (nothing searchable
 * once normalized): asking again cannot help, so it reads as "no one found". Any other answer but 200 throws.
 */
async function fetchPage(q: string, cursor: string | undefined) {
  const token = getAccessToken();
  const { data, response } = await api.GET("/users", {
    params: { query: { q, cursor } },
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (response.status === 422) return { items: [], nextCursor: null };
  if (!data) throw new SearchError(response.status);
  return data;
}

// Same rule as the profile page: retry only what may pass a moment later, twice at most.
const retryable = (failures: number, error: Error) =>
  failures < 2 && (!(error instanceof SearchError) || [502, 503, 504].includes(error.status));

export default function PeoplePage() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const search = useInfiniteQuery({
    queryKey: ["users", "search", query],
    queryFn: ({ pageParam }) => fetchPage(query, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: query !== "",
    retry: retryable,
  });

  const items = search.data?.pages.flatMap((page) => page.items) ?? [];
  const status = search.isPending ? "loading" : search.isError ? "error" : items.length === 0 ? "empty" : "ready";

  return (
    <section aria-labelledby="people-title">
      <PageHeading id="people-title">People</PageHeading>
      <div className="mt-6">
        <SearchField
          value={text}
          onChange={setText}
          onSubmit={() => setQuery(text.trim())}
          busy={query !== "" && search.isFetching && !search.isFetchingNextPage}
        />
      </div>
      <div className="mt-6">
        {query === "" ? (
          <EmptyState title="Find people at your school.">Type a name and press Search.</EmptyState>
        ) : (
          <PeopleList
            status={status}
            emptyTitle="No one found."
            emptyText="Try another name or a shorter one."
            hasMore={search.hasNextPage}
            loadingMore={search.isFetchingNextPage}
            onRetry={() => search.refetch()}
            onShowMore={() => search.fetchNextPage()}
          >
            {items.map((result) => (
              <ResultRow key={result.id} result={result} />
            ))}
          </PeopleList>
        )}
      </div>
    </section>
  );
}
