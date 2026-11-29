"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LoginError, register, RegisterError, type RegisterInput } from "@/lib/auth";
import { buttonClass, inputClass, labelClass, validateCredentials } from "../validation";

type UserType = "student" | "staff" | "teacher";

// The one field that depends on the user type: its form name and label.
const EXTRA_FIELD: Record<UserType, { name: string; label: string }> = {
  student: { name: "major", label: "Major" },
  staff: { name: "adminRole", label: "Admin role" },
  teacher: { name: "speciality", label: "Speciality" },
};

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
  const [userType, setUserType] = useState<UserType>("student");
  const [error, setError] = useState<string | null>(null);
  const extra = EXTRA_FIELD[userType];

  const signUp = useMutation({
    mutationFn: register,
    // replace, not push: Back from the feed should not return to the register form.
    onSuccess: () => router.replace("/feed"),
    onError: (err) => setError(errorMessage(err)),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input = toRegisterInput(data, userType);

    const missing = [input.firstName, input.lastName, String(data.get(extra.name) ?? "").trim()].includes("");
    const message = missing ? "Fill in every field." : validateCredentials(input.email, input.password);
    setError(message);
    if (message) return;

    signUp.mutate(input);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          First name
          <input name="firstName" autoComplete="given-name" required className={inputClass} />
        </label>
        <label className={labelClass}>
          Last name
          <input name="lastName" autoComplete="family-name" required className={inputClass} />
        </label>
      </div>
      <label className={labelClass}>
        Email
        <input name="email" type="email" autoComplete="email" required className={inputClass} />
      </label>
      <label className={labelClass}>
        Password
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          className={inputClass}
        />
      </label>
      <label className={labelClass}>
        I am a
        <select
          name="userType"
          value={userType}
          onChange={(event) => setUserType(event.target.value as UserType)}
          className={inputClass}
        >
          <option value="student">Student</option>
          <option value="staff">Staff</option>
          <option value="teacher">Teacher</option>
        </select>
      </label>
      {/* The key resets the input when the type changes, so a major never ends up sent as adminRole. */}
      <label key={extra.name} className={labelClass}>
        {extra.label}
        <input name={extra.name} required className={inputClass} />
      </label>

      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={signUp.isPending}
        aria-busy={signUp.isPending}
        className={`${buttonClass} disabled:cursor-not-allowed disabled:opacity-60`}
      >
        {signUp.isPending ? "Creating account…" : "Create account"}
      </button>

      <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        Already registered?{" "}
        <Link href="/login" className="font-medium text-zinc-900 underline dark:text-zinc-100">
          Sign in
        </Link>
      </p>
    </form>
  );
}
