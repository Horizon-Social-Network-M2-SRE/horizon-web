"use client";

import { useQuery } from "@tanstack/react-query";
import { Avatar } from "@/components/brand/brand";
import { ROLE_FIELD, ROLE_LABEL } from "@/components/brand/roles";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeading } from "@/components/ui/page-heading";
import { Panel } from "@/components/ui/panel";
import { api } from "@/lib/api/client";
import { getAccessToken } from "@/lib/auth";
import { ProfileError, retryable } from "./retry";

/** GET /users/me with the session's access token. Throws on any answer but 200. */
async function fetchMe() {
  const token = getAccessToken();
  const { data, response } = await api.GET("/users/me", {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!data) throw new ProfileError(response.status);
  return data;
}

type Me = Awaited<ReturnType<typeof fetchMe>>;

/** The one field that depends on the user type, narrowed on `userType` (StudentMe, StaffMe, TeacherMe). */
function typeField(me: Me): string {
  switch (me.userType) {
    case "student":
      return me.major;
    case "staff":
      return me.adminRole;
    case "teacher":
      return me.speciality;
  }
}

export default function ProfilePage() {
  const me = useQuery({ queryKey: ["users", "me"], queryFn: fetchMe, retry: retryable });

  return (
    <section aria-labelledby="profile-title">
      <PageHeading id="profile-title">Your profile</PageHeading>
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
          <Panel className="p-6 sm:p-8">
            <div className="flex items-center gap-4">
              <Avatar
                name={`${me.data.firstName} ${me.data.lastName}`}
                src={me.data.avatarUrl}
                className="size-16 text-xl"
              />
              <div className="min-w-0">
                <p className="truncate text-xl font-bold text-ink">
                  {me.data.firstName} {me.data.lastName}
                </p>
                <p className="text-ink-muted">{ROLE_LABEL[me.data.userType]}</p>
              </div>
            </div>
            <dl className="mt-6 border-t border-line pt-6">
              <dt className="text-sm font-semibold text-ink-muted">{ROLE_FIELD[me.data.userType].label}</dt>
              <dd className="mt-1 text-lg text-ink">{typeField(me.data)}</dd>
            </dl>
          </Panel>
        )}
      </div>
    </section>
  );
}
