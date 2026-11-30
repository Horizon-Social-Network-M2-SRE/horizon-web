"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { GOOGLE_ERRORS, login, LoginError } from "@/lib/auth";
import { AuthFrame } from "@/components/brand/auth-frame";
import { GoogleButton, OrDivider } from "@/components/brand/google-button";
import { fieldInput, fieldLabel, formPanel, goldButton, validateCredentials } from "../validation";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  // Coming back from Google with a refusal (?error=google_...): say why.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("error");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the URL after hydration
    if (code && GOOGLE_ERRORS[code]) setError(GOOGLE_ERRORS[code]);
  }, []);

  const signIn = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) => login(email, password),
    // replace, not push: Back from the feed should not return to the sign-in form.
    onSuccess: () => router.replace("/feed"),
    onError: (err) =>
      setError(
        // One message for both a wrong password and an unknown email: never say which one.
        err instanceof LoginError && err.status === 401
          ? "Incorrect email or password"
          : "Sign-in failed. Please try again.",
      ),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "");
    const password = String(data.get("password") ?? "");

    const message = validateCredentials(email, password);
    setError(message);
    if (message) return;

    signIn.mutate({ email, password });
  }

  return (
    <AuthFrame title="Welcome back." width="max-w-[520px]">
      <form onSubmit={handleSubmit} noValidate className={`${formPanel} flex flex-col gap-5`}>
        <GoogleButton />
        <OrDivider />
        <label className="block">
          <span className={fieldLabel}>Email</span>
          <input name="email" type="email" autoComplete="email" required className={fieldInput} />
        </label>
        <label className="block">
          <span className={fieldLabel}>Password</span>
          <input name="password" type="password" autoComplete="current-password" required className={fieldInput} />
        </label>

        {error && (
          <p role="alert" className="rounded-xl bg-alert/8 px-4 py-3 text-sm font-semibold text-alert ring-1 ring-alert/25">
            {error}
          </p>
        )}

        <button type="submit" disabled={signIn.isPending} aria-busy={signIn.isPending} className={goldButton}>
          {signIn.isPending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-center text-ink-muted">
        New to Horizon?{" "}
        <Link href="/register" className="font-bold text-navy underline">
          Create an account
        </Link>
      </p>
    </AuthFrame>
  );
}
