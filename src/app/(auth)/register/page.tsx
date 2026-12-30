"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AuthFrame } from "@/components/brand/auth-frame";
import { GoogleSignIn } from "@/components/brand/google-button";
import { ROLE_FIELD, RoleSwitch, USER_TYPES, type UserType } from "@/components/brand/roles";
import { WaitNotice } from "@/components/ui/wait-notice";
import { login, LoginError, register, RegisterError, type RegisterInput } from "@/lib/auth";
import { useWait, type WaitText } from "@/lib/use-wait";
import {
  fieldInput,
  fieldLabel,
  formPanel,
  goldButton,
  isValidEmail,
  passwordRules,
  TOO_MANY_ATTEMPTS,
  validateCredentials,
  type PasswordRule,
} from "../validation";

// The body for the chosen type: only its own field is sent (the API refuses the others).
function toRegisterInput(data: FormData, userType: UserType): RegisterInput {
  const text = (name: string) => String(data.get(name) ?? "").trim();
  const common = {
    firstName: text("firstName"),
    lastName: text("lastName"),
    email: text("email"),
    // Not trimmed: spaces are part of the password, as on the server.
    password: String(data.get("password") ?? ""),
  };
  switch (userType) {
    case "student":
      return { ...common, userType, major: text("major") };
    case "staff":
      return { ...common, userType, adminRole: text("adminRole") };
    case "teacher":
      return { ...common, userType, speciality: text("speciality") };
  }
}

function errorMessage(err: Error): string {
  if (err instanceof RegisterError && err.status === 409) {
    return "An account with this email already exists.";
  }
  if (err instanceof RegisterError && err.status === 422) {
    return err.detail ? `Check the form: ${err.detail}` : "Check the form and try again.";
  }
  return "Registration failed. Please try again.";
}

/** The account exists, and only signing in failed: no answer, a server error, or a changed email or password. */
function signInMessage(err: Error, createdEmail: string): string {
  if (err instanceof LoginError && err.status === 401) {
    return `Incorrect email or password. Your account was created with ${createdEmail}.`;
  }
  return "Your account was created, but signing in did not work. Please try again.";
}

/** The 429, which can also come after the account was created: register and sign-in are counted together. */
function waitText(created: boolean): WaitText {
  if (!created) return { reason: TOO_MANY_ATTEMPTS };
  return {
    reason: `Your account was created. ${TOO_MANY_ATTEMPTS}`,
    next: "You can continue",
    done: "Your account was created. You can sign in now.",
  };
}

// The email's own message, under the field.
function emailError(email: string): string | null {
  if (!email.trim()) return "Enter your email address.";
  return isValidEmail(email) ? null : "Enter a valid email address, like name@horizon-tech.tn.";
}

/**
 * The password rules, updated while typing. Neutral until something is typed (or the form is
 * sent), then each rule turns red or green. Screen readers hear a rule when its state changes.
 */
function PasswordHint({ rules, judged }: { rules: PasswordRule[]; judged: boolean }) {
  return (
    <ul id="password-hint" aria-live="polite" className="mt-1.5 space-y-0.5 text-sm">
      {rules.map((rule) => {
        const tone = !judged ? "text-ink-muted" : rule.met ? "text-success" : "text-alert";
        return (
          <li key={rule.label} className={`flex items-center gap-1.5 ${tone}`}>
            <span aria-hidden="true" className="w-3 text-center font-bold">
              {judged ? (rule.met ? "✓" : "✕") : "•"}
            </span>
            {rule.label}
            {judged && <span className="sr-only">{rule.met ? ": done" : ": not yet"}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export default function RegisterPage() {
  const router = useRouter();
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [userType, setUserType] = useState<UserType>("student");
  const [field, setField] = useState("");
  const [missing, setMissing] = useState(false);
  const [email, setEmail] = useState("");
  const [emailLeft, setEmailLeft] = useState(false);
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The email of the account once it exists and signing in failed: from then on the form only signs in.
  const [createdEmail, setCreatedEmail] = useState<string | null>(null);
  const { wait, waiting, start, clear } = useWait();
  const role = ROLE_FIELD[userType];
  // Shown once the person leaves the field (not on the first letter typed), or after sending.
  const emailMessage = emailLeft || sent ? emailError(email) : null;
  const rules = passwordRules(password);
  const passwordOk = rules.every((rule) => rule.met);

  // Carry over what was typed on the landing card (/register?name=...&userType=...&major=...).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const [given, ...family] = (params.get("name") ?? "").trim().split(/\s+/);
    const type = params.get("userType") as UserType | null;
    const chosen = type && USER_TYPES.includes(type) ? type : "student";
    /* eslint-disable react-hooks/set-state-in-effect -- one-time read of the URL after hydration */
    if (given) setFirst(given);
    if (family.length) setLast(family.join(" "));
    setUserType(chosen);
    setField(params.get(ROLE_FIELD[chosen].name) ?? "");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // replace, not push: Back from the feed should not return to the register form.
  const openFeed = () => router.replace("/feed");

  const signIn = useMutation({
    mutationFn: (input: { email: string; password: string }) => login(input.email, input.password),
    onSuccess: openFeed,
    onError: (err, input) => {
      // Set here and not after the 201, so the form does not change when all goes well.
      const created = createdEmail ?? input.email;
      setCreatedEmail(created);
      if (err instanceof LoginError && err.retryAfter) return start(err.retryAfter, waitText(true));
      setError(signInMessage(err, created));
    },
  });

  const signUp = useMutation({
    mutationFn: register,
    onSuccess: (_, { email, password }) => signIn.mutate({ email, password }),
    onError: (err) => {
      if (err instanceof RegisterError && err.retryAfter) return start(err.retryAfter, waitText(false));
      setError(errorMessage(err));
    },
  });
  const pending = signUp.isPending || signIn.isPending;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (waiting || pending) return;
    clear();
    if (createdEmail) {
      const message = validateCredentials(email, password);
      setError(message);
      if (!message) signIn.mutate({ email, password });
      return;
    }
    const input = toRegisterInput(new FormData(event.currentTarget), userType);

    const empty = [input.firstName, input.lastName, field.trim()].includes("");
    setMissing(empty);
    setSent(true);
    const message = empty
      ? "Fill in every field."
      : (validateCredentials(input.email, input.password) ?? (passwordOk ? null : "Check the password rules."));
    setError(message);
    if (message) return;

    signUp.mutate(input);
  }

  const invalid = (value: string) => (missing && !value.trim()) || undefined;

  return (
    <AuthFrame title={createdEmail ? "Almost there." : "Join Horizon."} width="max-w-[640px]">
      <form onSubmit={handleSubmit} noValidate className={`${formPanel} flex flex-col gap-6`}>
        {!createdEmail && (
          <>
            <GoogleSignIn label="Sign up with Google" note="With your @horizon-tech.tn or @horizon-university.tn account." />
            <RoleSwitch value={userType} onChange={setUserType} idPrefix="register-role" legend="I am a" />

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block">
                <span className={fieldLabel}>First name</span>
                <input
                  name="firstName"
                  value={first}
                  onChange={(event) => setFirst(event.target.value)}
                  autoComplete="given-name"
                  required
                  aria-invalid={invalid(first)}
                  className={fieldInput}
                />
              </label>
              <label className="block">
                <span className={fieldLabel}>Last name</span>
                <input
                  name="lastName"
                  value={last}
                  onChange={(event) => setLast(event.target.value)}
                  autoComplete="family-name"
                  required
                  aria-invalid={invalid(last)}
                  className={fieldInput}
                />
              </label>
            </div>

            <label key={role.name} className="block">
              <span className={fieldLabel}>{role.label}</span>
              <input
                name={role.name}
                value={field}
                onChange={(event) => setField(event.target.value)}
                placeholder={role.example}
                required
                aria-invalid={invalid(field)}
                className={fieldInput}
              />
            </label>
          </>
        )}

        <div className={`grid gap-5 sm:grid-cols-2 ${createdEmail ? "" : "border-t border-line pt-6"}`}>
          <div>
            <label className="block">
              <span className={fieldLabel}>Email</span>
              <input
                name="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                onBlur={() => setEmailLeft(email !== "")}
                autoComplete="email"
                required
                aria-invalid={emailMessage ? true : undefined}
                aria-describedby={emailMessage ? "email-error" : undefined}
                className={fieldInput}
              />
            </label>
            {emailMessage && (
              <p id="email-error" className="mt-1.5 text-sm font-semibold text-alert">
                {emailMessage}
              </p>
            )}
          </div>
          <div>
            <label className="block">
              <span className={fieldLabel}>Password</span>
              <input
                name="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={createdEmail ? "current-password" : "new-password"}
                required
                aria-invalid={sent && !passwordOk ? true : undefined}
                aria-describedby={createdEmail ? undefined : "password-hint"}
                className={fieldInput}
              />
            </label>
            {!createdEmail && <PasswordHint rules={rules} judged={password !== "" || sent} />}
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-alert/8 px-4 py-3 text-sm font-semibold text-alert ring-1 ring-alert/25">
            {error}
          </p>
        )}

        {wait && <WaitNotice wait={wait} />}

        <button type="submit" disabled={pending || waiting} aria-busy={pending} className={goldButton}>
          {signIn.isPending ? "Signing in…" : signUp.isPending ? "Creating account…" : createdEmail ? "Sign in" : "Create account"}
        </button>
      </form>

      <p className="mt-6 text-center text-ink-muted">
        Already on Horizon?{" "}
        <Link href="/login" className="font-bold text-navy underline">
          Sign in
        </Link>
      </p>
    </AuthFrame>
  );
}
