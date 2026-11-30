"use client";

import { useQuery } from "@tanstack/react-query";
import { googleEnabled, googleStartUrl } from "@/lib/auth";

/**
 * "Continue with Google": a plain link, because the API answers with a redirect to Google
 * (a fetch could not follow it). Follows Google's button guidelines: white, the G mark, its name.
 */
export function GoogleButton({ label = "Continue with Google" }: { label?: string }) {
  return (
    <a
      href={googleStartUrl}
      className="press inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-full bg-white px-6 text-base font-bold text-ink ring-1 ring-line hover:bg-navy-50 hover:ring-navy-300"
    >
      <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      {label}
    </a>
  );
}

/** The "or" rule between Google and the email form. */
export function OrDivider() {
  return (
    <div className="flex items-center gap-3 text-sm text-ink-muted" role="separator">
      <span className="h-px flex-1 bg-line" />
      or with your email
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

/**
 * The Google button and the "or" rule, only when the API has Google sign-in configured: without
 * a client nothing is shown, rather than a button that can only fail.
 */
export function GoogleSignIn({ label, note }: { label?: string; note?: string }) {
  const enabled = useQuery({ queryKey: ["google-enabled"], queryFn: googleEnabled, staleTime: Infinity, retry: false });
  if (!enabled.data) return null;
  return (
    <>
      <div className="flex flex-col gap-3">
        <GoogleButton label={label} />
        {note && <p className="text-center text-sm text-ink-muted">{note}</p>}
      </div>
      <OrDivider />
    </>
  );
}
