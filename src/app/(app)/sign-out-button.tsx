"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { logout } from "@/lib/auth";

/**
 * Ends the session on the API (refresh cookie cleared, token refused), forgets what the signed-in
 * pages loaded, then goes to sign-in.
 */
export function SignOutButton() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  // With cacheComponents, Next keeps the signed-in layout hidden (React Activity) after the move
  // to /login, state included, and shows it again at the next sign-in. Hiding it runs this
  // cleanup, so the button comes back as "Sign out" (#38).
  useEffect(() => () => setBusy(false), []);

  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await logout().catch(() => undefined);
        // The next account to sign in on this tab must not see this one's profile, even briefly.
        queryClient.clear();
        router.replace("/login");
      }}
      className="press inline-flex min-h-11 items-center rounded-full px-4 text-sm font-bold text-white ring-1 ring-navy-300/50 hover:bg-navy-700 disabled:opacity-60"
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
