"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AuthFrame } from "@/components/brand/auth-frame";
import { ROLE_FIELD, RoleSwitch, type UserType } from "@/components/brand/roles";
import { WaitNotice } from "@/components/ui/wait-notice";
import { completeGoogleSignup, getGoogleSignup, RegisterError, type GoogleSignupInput } from "@/lib/auth";
import { useWait } from "@/lib/use-wait";
import { fieldInput, fieldLabel, formPanel, goldButton, TOO_MANY_ATTEMPTS } from "../../validation";

function toInput(first: string, last: string, userType: UserType, field: string): GoogleSignupInput {
  const common = { firstName: first.trim(), lastName: last.trim() };
  switch (userType) {
    case "student":
      return { ...common, userType, major: field.trim() };
    case "staff":
      return { ...common, userType, adminRole: field.trim() };
    case "teacher":
      return { ...common, userType, speciality: field.trim() };
  }
}

/** Last step of "Sign up with Google": Google gave the email and name, the person adds their role. */
export default function GoogleSignupPage() {
  const router = useRouter();
  const pending = useQuery({ queryKey: ["google-signup"], queryFn: getGoogleSignup, retry: false });
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [userType, setUserType] = useState<UserType>("student");
  const [field, setField] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { wait, waiting, start, clear } = useWait();
  const role = ROLE_FIELD[userType];

  useEffect(() => {
    if (!pending.data) return;
    /* eslint-disable react-hooks/set-state-in-effect -- prefill once from what Google returned */
    setFirst(pending.data.firstName);
    setLast(pending.data.lastName);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [pending.data]);

  const finish = useMutation({
    mutationFn: completeGoogleSignup,
    onSuccess: () => router.replace("/feed"),
    onError: (err) => {
      if (err instanceof RegisterError && err.retryAfter) return start(err.retryAfter, { reason: TOO_MANY_ATTEMPTS });
      setError(
        err instanceof RegisterError && err.status === 409
          ? "An account with this email already exists. Sign in with Google from the sign-in page."
          : err instanceof RegisterError && err.status === 404
            ? "This Google sign-up expired. Start again with Google."
            : "Your account could not be created. Please try again.",
      );
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (waiting) return;
    clear();
    const missing = [first, last, field].some((value) => !value.trim());
    setError(missing ? "Fill in every field." : null);
    if (!missing) finish.mutate(toInput(first, last, userType, field));
  }

  if (pending.isPending) {
    return (
      <AuthFrame title="Almost there." width="max-w-[640px]">
        <p className={`${formPanel} text-ink-muted`}>Getting your Google account…</p>
      </AuthFrame>
    );
  }

  if (!pending.data) {
    return (
      <AuthFrame title="Almost there." width="max-w-[640px]">
        <div className={`${formPanel} flex flex-col gap-4`}>
          <p role="alert" className="font-semibold text-ink">
            This Google sign-up expired or was already used.
          </p>
          <Link href="/login" className={goldButton}>
            Back to sign in
          </Link>
        </div>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Almost there." width="max-w-[640px]">
      <form onSubmit={handleSubmit} noValidate className={`${formPanel} flex flex-col gap-6`}>
        <p className="text-ink-muted">
          Signed in with Google as <span className="font-bold text-ink">{pending.data.email}</span>. Tell your campus
          what you do.
        </p>

        <RoleSwitch value={userType} onChange={setUserType} idPrefix="google-role" legend="I am a" />

        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block">
            <span className={fieldLabel}>First name</span>
            <input value={first} onChange={(event) => setFirst(event.target.value)} autoComplete="given-name" className={fieldInput} />
          </label>
          <label className="block">
            <span className={fieldLabel}>Last name</span>
            <input value={last} onChange={(event) => setLast(event.target.value)} autoComplete="family-name" className={fieldInput} />
          </label>
        </div>

        <label key={role.name} className="block">
          <span className={fieldLabel}>{role.label}</span>
          <input value={field} onChange={(event) => setField(event.target.value)} placeholder={role.example} className={fieldInput} />
        </label>

        {error && (
          <p role="alert" className="rounded-xl bg-alert/8 px-4 py-3 text-sm font-semibold text-alert ring-1 ring-alert/25">
            {error}
          </p>
        )}

        {wait && <WaitNotice wait={wait} />}

        <button type="submit" disabled={finish.isPending || waiting} aria-busy={finish.isPending} className={goldButton}>
          {finish.isPending ? "Creating account…" : "Create account"}
        </button>
      </form>
    </AuthFrame>
  );
}
