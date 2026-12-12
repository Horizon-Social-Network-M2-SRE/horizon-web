"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { ROLE_FIELD } from "@/components/brand/roles";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeading } from "@/components/ui/page-heading";
import { Panel } from "@/components/ui/panel";
import { fieldInput, fieldLabel, goldButton } from "@/app/(auth)/validation";
import {
  changes,
  fetchMe,
  type FormErrors,
  initialForm,
  LIMITS,
  ME_KEY,
  type Me,
  type ProfileForm,
  SaveError,
  updateMe,
  validate,
} from "../me";
import { retryable } from "../retry";

/** What to tell the user when the save failed, by cause. */
function saveMessage(error: Error): string {
  if (!(error instanceof SaveError)) {
    // No answer at all (network down, gateway unreachable).
    return "We could not reach Horizon. Your changes were not saved: check your connection and press Save again.";
  }
  if (error.status === 422) {
    const label = error.field ? FIELD_LABEL[error.field] : undefined;
    const detail = error.detail ?? "a value was refused";
    return label ? `${label}: ${detail}` : `Your changes were refused: ${detail}`;
  }
  if (error.status === 503) {
    return "Horizon is busy right now. Your changes were not saved: please press Save again in a moment.";
  }
  // Any other error. A 401 does not get here: the session is refreshed, or the visitor goes to /login.
  return "Your changes could not be saved. Please try again.";
}

const FIELD_LABEL: Record<string, string> = {
  firstName: "First name",
  lastName: "Last name",
  bio: "Bio",
  avatarUrl: "Avatar URL",
  major: "Major",
  speciality: "Speciality",
  adminRole: "Admin role",
};

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className={fieldLabel}>
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm font-semibold text-alert">
          {error}
        </p>
      )}
    </div>
  );
}

function EditForm({ me }: { me: Me }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const own = ROLE_FIELD[me.userType];
  const [form, setForm] = useState<ProfileForm>(() => initialForm(me));
  const [errors, setErrors] = useState<FormErrors>({});

  const save = useMutation({
    mutationFn: updateMe,
    onSuccess: (updated) => {
      queryClient.setQueryData(ME_KEY, updated);
      router.push("/profile");
    },
  });

  // The field a 422 points at (its own-type field is shown as "own" here).
  const refused = save.error instanceof SaveError && save.error.status === 422 ? save.error.field : undefined;
  const refusedKey = refused === own.name ? "own" : refused;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate(form, own.label);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const body = changes(me, form);
    if (Object.keys(body).length === 0) {
      // Nothing changed: nothing to send.
      router.push("/profile");
      return;
    }
    save.mutate(body);
  }

  // Props shared by every input: value, change handler, and the error/hint wiring.
  function bind(key: keyof ProfileForm, hint?: boolean) {
    const invalid = Boolean(errors[key]) || refusedKey === key;
    const describedBy = [hint && `${key}-hint`, errors[key] && `${key}-error`].filter(Boolean).join(" ");
    return {
      id: key,
      name: key === "own" ? own.name : key,
      value: form[key],
      onChange: (event: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: event.target.value })),
      "aria-invalid": invalid || undefined,
      "aria-describedby": describedBy || undefined,
    };
  }

  return (
    <Panel className="p-6 sm:p-8">
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="firstName" label="First name" error={errors.firstName}>
            <input {...bind("firstName")} autoComplete="given-name" maxLength={LIMITS.name} className={fieldInput} />
          </Field>
          <Field id="lastName" label="Last name" error={errors.lastName}>
            <input {...bind("lastName")} autoComplete="family-name" maxLength={LIMITS.name} className={fieldInput} />
          </Field>
        </div>
        <Field id="own" label={own.label} error={errors.own}>
          <input {...bind("own")} maxLength={LIMITS.name} className={fieldInput} />
        </Field>
        <Field id="bio" label="Bio" error={errors.bio} hint={`Optional, up to ${LIMITS.bio} characters.`}>
          <textarea {...bind("bio", true)} rows={4} maxLength={LIMITS.bio} className={`${fieldInput} py-3`} />
        </Field>
        <Field id="avatarUrl" label="Avatar URL" error={errors.avatarUrl} hint="Optional, an http:// or https:// link.">
          <input
            {...bind("avatarUrl", true)}
            type="url"
            inputMode="url"
            maxLength={LIMITS.avatarUrl}
            placeholder="https://example.com/avatar.png"
            className={fieldInput}
          />
        </Field>

        {save.isError && (
          <p role="alert" className="rounded-xl bg-alert/8 px-4 py-3 text-sm font-semibold text-alert ring-1 ring-alert/25">
            {saveMessage(save.error)}
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
          <Link
            href="/profile"
            className="press inline-flex min-h-12 items-center justify-center rounded-full px-6 font-semibold text-navy ring-1 ring-line hover:ring-navy-300"
          >
            Cancel
          </Link>
          <button type="submit" disabled={save.isPending} aria-busy={save.isPending} className={`${goldButton} sm:w-auto`}>
            {save.isPending ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </Panel>
  );
}

export default function EditProfilePage() {
  const me = useQuery({ queryKey: ME_KEY, queryFn: fetchMe, retry: retryable });

  return (
    <section aria-labelledby="edit-profile-title">
      <PageHeading id="edit-profile-title">Edit profile</PageHeading>
      <div className="mt-6">
        {me.isPending ? (
          <Panel className="p-6 sm:p-8">
            <p role="status" className="text-center text-ink-muted">
              Loading your profile…
            </p>
          </Panel>
        ) : me.isError ? (
          <div role="alert">
            <EmptyState title="Your profile could not be loaded.">
              Something went wrong on our side or on the way. Please try again.{" "}
              <button
                type="button"
                onClick={() => me.refetch()}
                disabled={me.isFetching}
                className="press mx-auto mt-4 flex min-h-11 items-center rounded-full bg-navy px-5 text-sm font-bold text-white hover:bg-navy-700 disabled:opacity-60"
              >
                {me.isFetching ? "Trying again…" : "Try again"}
              </button>
            </EmptyState>
          </div>
        ) : (
          <EditForm me={me.data} />
        )}
      </div>
    </section>
  );
}
