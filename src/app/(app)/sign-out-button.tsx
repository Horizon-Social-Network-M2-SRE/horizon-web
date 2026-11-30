"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { logout } from "@/lib/auth";

/** Ends the session on the API (refresh cookie cleared, token refused), then goes to sign-in. */
export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await logout().catch(() => undefined);
        router.replace("/login");
      }}
      className="press inline-flex min-h-11 items-center rounded-full px-4 text-sm font-bold text-white ring-1 ring-navy-300/50 hover:bg-navy-700 disabled:opacity-60"
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
