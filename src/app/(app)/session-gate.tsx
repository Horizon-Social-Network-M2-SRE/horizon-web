"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { restoreSession } from "@/lib/auth";
import { setSessionEndHandler } from "@/lib/session";

/**
 * Signed-in pages need an access token. After a reload, or the redirect back from Google, only
 * the refresh cookie is left: trade it for a token, or send the visitor to sign in.
 */
export function SessionGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  // A 401 that a refresh cannot fix (see withSession) ends the session: back to sign-in. The page
  // is hidden at once, so it does not show that 401 as an error while /login loads.
  useEffect(() => {
    setSessionEndHandler(() => {
      setReady(false);
      router.replace("/login");
    });
  }, [router]);

  useEffect(() => {
    let active = true;
    restoreSession().then((signedIn) => {
      if (!active) return;
      if (signedIn) setReady(true);
      else router.replace("/login");
    });
    return () => {
      active = false;
    };
  }, [router]);

  return ready ? children : <p className="py-10 text-center text-ink-muted">Signing you in…</p>;
}
