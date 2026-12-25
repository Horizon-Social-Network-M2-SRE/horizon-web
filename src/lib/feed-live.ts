// Live feed updates over the API's WebSocket (S3-08, backend README "Live feed").
//
// A signed-in client opens /ws (same origin, through the gateway) and is nudged on every new
// post: a LiveEvent of the contract (S3-09), "feed.post", or "resync" after a gap on this replica.
// Either one is just a nudge, not the post itself: catch up with GET /feed?since=<cursor> (app/lib/feed.ts),
// which also deduplicates a nudge sent twice by a retried fan-out.
//
// Disable the socket with NEXT_PUBLIC_FEED_LIVE_WS=false: the feed then only polls, which is also
// what carries it while the socket is down or still reconnecting, so "the feed still updates with
// WebSocket disabled" (S3-08's second acceptance criterion) and an unreliable network behave the
// same way, by construction, rather than as two code paths kept in sync by hand.
"use client";

import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { components } from "@/lib/api/schema";
import { getAccessToken, refreshSession, subscribeSession } from "@/lib/auth";
import { catchUpFeed, FEED_KEY, type Feed } from "@/lib/feed";

// A function, not a module-level constant: read at the moment the hook runs, so a test can stub
// the env var per test rather than at import time, once, for the whole file.
const wsEnabled = () => process.env.NEXT_PUBLIC_FEED_LIVE_WS !== "false";
const POLL_MS = 20_000;
const INITIAL_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;
// The handshake close code for a missing, invalid or expired token (backend README "Live feed").
const UNAUTHORIZED_CLOSE_CODE = 4401;

type LiveEvent = components["schemas"]["LiveEvent"];
// Every event type of the contract. An event added or renamed there fails the build here, once the
// client is regenerated, until this file handles it.
const LIVE_EVENT_TYPES: Record<LiveEvent["type"], true> = { "feed.post": true, resync: true };

/** Checked at run time too: an api newer than this page can send an event it does not know. */
function isLiveEvent(message: unknown): message is LiveEvent {
  return (
    typeof message === "object" &&
    message !== null &&
    "type" in message &&
    typeof message.type === "string" &&
    Object.hasOwn(LIVE_EVENT_TYPES, message.type)
  );
}

function wsUrl(): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws`;
}

function catchUp(client: QueryClient): void {
  const since = client.getQueryData<Feed>(FEED_KEY)?.cursor;
  if (since) void catchUpFeed(client, since);
  else void client.invalidateQueries({ queryKey: FEED_KEY });
}

/**
 * Keeps the feed current without a manual refresh: a WebSocket nudge, or, while it is disabled or
 * down, a poll, triggers a catch-up read. Call once from a mounted feed page.
 */
export function useLiveFeed(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    let cancelled = false;
    let socket: WebSocket | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let backoff = INITIAL_BACKOFF_MS;

    const startPolling = () => {
      pollTimer ??= setInterval(() => catchUp(queryClient), POLL_MS);
    };
    const stopPolling = () => {
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = null;
    };

    const scheduleReconnect = () => {
      if (cancelled || reconnectTimer) return;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, backoff);
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
    };

    function connect() {
      if (cancelled) return;
      const token = getAccessToken();
      if (!token) return; // signed out: the page itself is about to go, nothing to connect with
      const ws = new WebSocket(wsUrl(), ["horizon.v1", `bearer.${token}`]);
      socket = ws;
      ws.onopen = () => {
        backoff = INITIAL_BACKOFF_MS;
        stopPolling(); // the socket itself now carries the live updates
        catchUp(queryClient); // whatever happened while it was closed
      };
      ws.onmessage = (event) => {
        let message: unknown;
        try {
          message = JSON.parse(event.data as string);
        } catch {
          return; // not JSON: ignore rather than crash the page
        }
        if (isLiveEvent(message)) catchUp(queryClient);
      };
      ws.onclose = (event) => {
        if (socket !== ws) return; // superseded by a newer attempt already
        socket = null;
        startPolling(); // never silently stop updating while a reconnect is pending
        if (event.code === UNAUTHORIZED_CLOSE_CODE) void refreshSession().catch(() => {});
        scheduleReconnect();
      };
      ws.onerror = () => ws.close();
    }

    // The feed's own useQuery already does the first read; this hook only keeps it current from
    // here on, whichever path is active.
    if (wsEnabled()) connect();
    else startPolling();

    // A refreshed, signed-in or signed-out token: reconnect at once rather than on the next close,
    // so a just-refreshed token does not wait out the current backoff to take effect.
    const unsubscribe = subscribeSession(() => {
      if (!wsEnabled() || cancelled) return;
      socket?.close();
    });

    return () => {
      cancelled = true;
      unsubscribe();
      stopPolling();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [queryClient]);
}
