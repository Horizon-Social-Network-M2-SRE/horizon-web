"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ConnectButton, type ConnectState } from "@/components/people/connect-button";
import { PeopleList } from "@/components/people/people-list";
import { SearchField } from "@/components/people/search-field";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeading } from "@/components/ui/page-heading";
import { PersonRow } from "@/components/ui/person-row";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { getAccessToken } from "@/lib/auth";

type Result = components["schemas"]["SearchPage"]["items"][number];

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

/** The one detail that depends on the user type, narrowed on `userType`. */
function detail(result: Result): string {
  switch (result.userType) {
    case "student":
      return result.major;
    case "staff":
      return result.adminRole;
    case "teacher":
      return result.speciality;
  }
}

/**
 * What the Connect slot shows for the caller's link with this person. Sending a request comes with the
 * connections routes (S2-04): until then, "none" and "pending_received" show nothing to press.
 */
function action(result: Result) {
  const name = `${result.firstName} ${result.lastName}`;
  const states: Partial<Record<Result["connection"], ConnectState>> = {
    pending_sent: "pending",
    connected: "connected",
  };
  const state = states[result.connection];
  return state ? <ConnectButton state={state} name={name} onConnect={() => {}} /> : null;
}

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
              <PersonRow
                key={result.id}
                name={`${result.firstName} ${result.lastName}`}
                type={result.userType}
                detail={detail(result)}
                action={action(result)}
              />
            ))}
          </PeopleList>
        )}
      </div>
    </section>
  );
}
