"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Avatar } from "@/components/brand/brand";
import { ROLE_FIELD, ROLE_LABEL } from "@/components/brand/roles";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeading } from "@/components/ui/page-heading";
import { Panel } from "@/components/ui/panel";
import { fetchMe, ME_KEY, typeField } from "./me";
import { retryable } from "./retry";

export default function ProfilePage() {
  const me = useQuery({ queryKey: ME_KEY, queryFn: fetchMe, retry: retryable });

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
            <dl className="mt-6 flex flex-col gap-5 border-t border-line pt-6">
              {/* Optional: shown only when the user wrote one. avatarUrl is not shown as an image (external URL). */}
              {me.data.bio?.trim() && (
                <div>
                  <dt className="text-sm font-semibold text-ink-muted">Bio</dt>
                  <dd className="mt-1 whitespace-pre-line text-ink">{me.data.bio}</dd>
                </div>
              )}
              <div>
                <dt className="text-sm font-semibold text-ink-muted">{ROLE_FIELD[me.data.userType].label}</dt>
                <dd className="mt-1 text-lg text-ink">{typeField(me.data)}</dd>
              </div>
            </dl>
            <Link
              href="/profile/edit"
              className="press mt-6 inline-flex min-h-11 items-center rounded-full bg-navy px-5 text-sm font-bold text-white hover:bg-navy-700"
            >
              Edit profile
            </Link>
          </Panel>
        )}
      </div>
    </section>
  );
}
