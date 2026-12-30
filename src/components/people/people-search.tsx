"use client";

import { type InfiniteData, type QueryClient, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Panel } from "@/components/ui/panel";
import { PersonRow } from "@/components/ui/person-row";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { detail, fullName, sendRequest } from "@/lib/connections";
import { withSession } from "@/lib/session";
import { ConnectButton } from "./connect-button";
import { PeopleList } from "./people-list";
import { SearchField } from "./search-field";

type SearchPage = components["schemas"]["SearchPage"];
type Suggestions = components["schemas"]["Suggestions"];
type Result = SearchPage["items"][number];

const SEARCH_KEY = ["users", "search"];
const SUGGESTIONS_KEY = ["users", "suggestions"];
/** The rows of the landing page's card. */
const SUGGESTED = 5;

/** Marks `id` as asked in every list already read, so the row still says so after a search and back. */
function markSent(client: QueryClient, id: string) {
  const mark = <T extends { items: Result[] }>(page: T): T => ({
    ...page,
    items: page.items.map((item) => (item.id === id ? { ...item, connection: "pending_sent" as const } : item)),
  });
  client.setQueryData<Suggestions>(SUGGESTIONS_KEY, (old) => old && mark(old));
  client.setQueriesData<InfiniteData<SearchPage>>({ queryKey: SEARCH_KEY }, (old) => old && { ...old, pages: old.pages.map(mark) });
}

/** One person with their Connect slot: the caller's link, or the request being sent now. */
function ResultRow({ result, onExists }: { result: Result; onExists: () => void }) {
  const name = fullName(result);
  const queryClient = useQueryClient();
  const send = useMutation({
    mutationFn: () => sendRequest(result.id),
    onSuccess: async (outcome) => {
      if (outcome === "sent") return markSent(queryClient, result.id);
      // A 409 means the link changed since this list was read: read it again, the API decides the row.
      // Awaited, so the button stays on "Sending…" until the new row is ready.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: SEARCH_KEY }),
        queryClient.invalidateQueries({ queryKey: SUGGESTIONS_KEY }),
      ]);
      onExists();
    },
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
  return <PersonRow flat name={name} type={result.userType} detail={detail(result)} avatarUrl={result.avatarUrl} action={action} />;
}

/** The API answered, but not with a list of people. */
class PeopleError extends Error {
  constructor(
    readonly status: number,
    path: string,
  ) {
    super(`GET ${path} failed (${status})`);
  }
}

/**
 * One page of GET /users for `q`, after `cursor`. A 422 means `q` cannot be searched (nothing searchable
 * once normalized): asking again cannot help, so it reads as "no one found". Any other answer but 200 throws.
 */
async function fetchPage(q: string, cursor: string | undefined) {
  const { data, response } = await withSession((headers) =>
    api.GET("/users", { params: { query: { q, cursor } }, headers }),
  );
  if (response.status === 422) return { items: [], nextCursor: null };
  if (!data) throw new PeopleError(response.status, "/users");
  return data;
}

/** People the API suggests, best first: never someone the caller already has a link with. */
async function fetchSuggestions(): Promise<Suggestions> {
  const { data, response } = await withSession((headers) =>
    api.GET("/users/suggestions", { params: { query: { limit: SUGGESTED } }, headers }),
  );
  if (!data) throw new PeopleError(response.status, "/users/suggestions");
  return data;
}

// Same rule as the profile page: retry only what may pass a moment later, twice at most.
const retryable = (failures: number, error: Error) =>
  failures < 2 && (!(error instanceof PeopleError) || [502, 503, 504].includes(error.status));

/**
 * The Find people card: suggestions until a name is searched, and again once the box is emptied. Used
 * by the People page and beside the feed; `titleId` differs, as Next keeps the hidden page in the DOM.
 */
export function PeopleSearch({ titleId }: { titleId: string }) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const searching = query !== "";
  // The suggested person a 409 took out of the list: their button is gone, this line takes the focus.
  const [linked, setLinked] = useState<string | null>(null);
  const linkedLine = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (linked) linkedLine.current?.focus();
  }, [linked]);
  // Leaving the page hides it without unmounting it: the line must not wait there and take the focus back.
  useEffect(() => () => setLinked(null), []);

  const suggestions = useQuery({ queryKey: SUGGESTIONS_KEY, queryFn: fetchSuggestions, retry: retryable });
  const search = useInfiniteQuery({
    queryKey: [...SEARCH_KEY, query],
    queryFn: ({ pageParam }) => fetchPage(query, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: searching,
    retry: retryable,
  });

  const list = searching ? search : suggestions;
  const items = (searching ? search.data?.pages.flatMap((page) => page.items) : suggestions.data?.items) ?? [];
  // People already read stay on screen when a later read fails.
  const status = list.data ? (items.length === 0 ? "empty" : "ready") : list.isError ? "error" : "loading";

  const show = (name: string) => {
    setLinked(null);
    setQuery(name);
  };

  return (
    <Panel className="p-4 sm:p-6">
      <h2 id={titleId} className="mb-4 font-bold text-ink">
        Find people
      </h2>
      <SearchField
        value={text}
        onChange={(value) => {
          setText(value);
          if (value.trim() === "") show("");
        }}
        onSubmit={() => show(text.trim())}
        busy={searching && search.isFetching && !search.isFetchingNextPage}
      />
      {linked ? (
        <p ref={linkedLine} tabIndex={-1} className="mt-3 text-sm text-ink">
          There is already a request or a connection between you and {linked}.{" "}
          <Link href="/requests" className="font-bold text-navy underline">
            See Requests
          </Link>
        </p>
      ) : null}
      <div className="mt-3">
        <PeopleList
          flat
          label={searching ? "Search results" : "Suggested people"}
          status={status}
          emptyTitle={searching ? "No one found." : "No one to suggest yet."}
          emptyText={searching ? "Try another name or a shorter one." : "Search by name to find someone at your school."}
          hasMore={searching && search.hasNextPage}
          loadingMore={search.isFetchingNextPage}
          onRetry={() => list.refetch()}
          onShowMore={() => search.fetchNextPage()}
        >
          {items.map((result) => (
            <ResultRow
              key={result.id}
              result={result}
              onExists={() => {
                if (!searching) setLinked(fullName(result));
              }}
            />
          ))}
        </PeopleList>
      </div>
    </Panel>
  );
}
