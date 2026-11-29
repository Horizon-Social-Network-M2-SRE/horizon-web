"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { login, LoginError } from "@/lib/auth";
import { buttonClass, inputClass, labelClass, validateCredentials } from "../validation";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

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
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <label className={labelClass}>
        Email
        <input name="email" type="email" autoComplete="email" required className={inputClass} />
      </label>
      <label className={labelClass}>
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </label>

      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={signIn.isPending}
        aria-busy={signIn.isPending}
        className={`${buttonClass} disabled:cursor-not-allowed disabled:opacity-60`}
      >
        {signIn.isPending ? "Signing in…" : "Sign in"}
      </button>

      <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        No account yet?{" "}
        <Link href="/register" className="font-medium text-zinc-900 underline dark:text-zinc-100">
          Create one
        </Link>
      </p>
    </form>
  );
}
