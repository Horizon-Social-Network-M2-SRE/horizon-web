"use client";

import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { getAccessToken, subscribeSession } from "./auth";
import { fetchPendingCount, PENDING_PAGE } from "./connections";

/** Under ["connections"]: answering a request on the Requests page refreshes the badge too. */
export const PENDING_COUNT_KEY = ["connections", "requests", "pending-count"] as const;
export const PENDING_REFRESH_MS = 60_000;

const signedInNow = () => getAccessToken() !== null;

/** True while there is an access token; re-renders when the session starts or ends. */
export function useSignedIn(): boolean {
  return useSyncExternalStore(subscribeSession, signedInNow, () => false);
}

/**
 * The text of the Requests badge: "3", "50+", or null for no badge (none waiting, signed out, or
 * the count failed). Read when the session starts, when the window regains focus, and every
 * minute while the tab is visible. A failure is never retried here: the next refresh tries again.
 */
export function usePendingRequestsBadge(): string | null {
  const signedIn = useSignedIn();
  const pending = useQuery({
    queryKey: PENDING_COUNT_KEY,
    queryFn: fetchPendingCount,
    enabled: signedIn,
    refetchInterval: PENDING_REFRESH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: false,
  });
  // A failed refresh hides the badge rather than show a count that may be stale.
  if (!signedIn || pending.isError || !pending.data || pending.data.count === 0) return null;
  return pending.data.more ? `${PENDING_PAGE}+` : String(pending.data.count);
}
