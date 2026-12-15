"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { restoreSession } from "@/lib/auth";
import { setSessionEndHandler } from "@/lib/session";

/**
 * Signed-in pages need an access token. After a reload, or the redirect back from Google, only
 * the refresh cookie is left: trade it for a token, or send the visitor to sign in. An outage is
 * not a sign-out: say so and let the visitor try again.
 */
export function SessionGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // A 401 that a refresh cannot fix (see withSession) ends the session: back to sign-in. The page
  // is hidden at once, so it does not show that 401 as an error while /login loads.
  useEffect(() => {
    setSessionEndHandler(() => {
      setReady(false);
      // As on Sign out: the next account on this tab must not see this one's feed or profile.
      queryClient.clear();
      router.replace("/login");
    });
  }, [router, queryClient]);

  useEffect(() => {
    let active = true;
    restoreSession().then(
      (signedIn) => {
        if (!active) return;
        if (signedIn) setReady(true);
        else router.replace("/login");
      },
      () => {
        if (active) setFailed(true);
      },
    );
    // Also runs when Next hides this layout (kept with its state while on /login, see #38): the
    // outage screen must not come back after the next sign-in.
    return () => {
      active = false;
      setFailed(false);
    };
  }, [router, attempt]);

  if (failed) {
    return (
      <div role="alert">
        <EmptyState title="Horizon is not available right now.">
          Something went wrong on our side or on the way. Please try again in a moment.{" "}
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="press mx-auto mt-4 flex min-h-11 items-center rounded-full bg-navy px-5 text-sm font-bold text-white hover:bg-navy-700"
          >
            Try again
          </button>
        </EmptyState>
      </div>
    );
  }

  return ready ? children : <p className="py-10 text-center text-ink-muted">Signing you in…</p>;
}
