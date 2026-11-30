"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AuthFrame } from "@/components/brand/auth-frame";
import { GoogleButton, OrDivider } from "@/components/brand/google-button";
import { ROLE_FIELD, RoleSwitch, USER_TYPES, type UserType } from "@/components/brand/roles";
import { LoginError, register, RegisterError, type RegisterInput } from "@/lib/auth";
import { fieldInput, fieldLabel, formPanel, goldButton, validateCredentials } from "../validation";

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
  if (err instanceof LoginError) {
    // The account exists; only the automatic sign-in failed.
    return "Your account was created. Please sign in.";
  }
  return "Registration failed. Please try again.";
}

export default function RegisterPage() {
  const router = useRouter();
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [userType, setUserType] = useState<UserType>("student");
  const [field, setField] = useState("");
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const role = ROLE_FIELD[userType];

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

  const signUp = useMutation({
    mutationFn: register,
    // replace, not push: Back from the feed should not return to the register form.
    onSuccess: () => router.replace("/feed"),
    onError: (err) => setError(errorMessage(err)),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = toRegisterInput(new FormData(event.currentTarget), userType);

    const empty = [input.firstName, input.lastName, field.trim()].includes("");
    setMissing(empty);
    const message = empty ? "Fill in every field." : validateCredentials(input.email, input.password);
    setError(message);
    if (message) return;

    signUp.mutate(input);
  }

  const invalid = (value: string) => (missing && !value.trim()) || undefined;

  return (
    <AuthFrame title="Join Horizon." width="max-w-[640px]">
      <form onSubmit={handleSubmit} noValidate className={`${formPanel} flex flex-col gap-6`}>
        <div className="flex flex-col gap-3">
          <GoogleButton label="Sign up with Google" />
          <p className="text-center text-sm text-ink-muted">With your @horizon-tech.tn or @horizon-university.tn account.</p>
        </div>
        <OrDivider />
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

        <div className="grid gap-5 border-t border-line pt-6 sm:grid-cols-2">
          <label className="block">
            <span className={fieldLabel}>Email</span>
            <input name="email" type="email" autoComplete="email" required className={fieldInput} />
          </label>
          <div>
            <label className="block">
              <span className={fieldLabel}>Password</span>
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                required
                aria-describedby="password-hint"
                className={fieldInput}
              />
            </label>
            <p id="password-hint" className="mt-1.5 text-sm text-ink-muted">
              At least 8 characters.
            </p>
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-alert/8 px-4 py-3 text-sm font-semibold text-alert ring-1 ring-alert/25">
            {error}
          </p>
        )}

        <button type="submit" disabled={signUp.isPending} aria-busy={signUp.isPending} className={goldButton}>
          {signUp.isPending ? "Creating account…" : "Create account"}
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
