"use client";

import { useState } from "react";
import { RoleSwitch, type UserType } from "@/components/brand/roles";

/** Join as Student, Teacher or Staff: a GET form, so it works before JavaScript loads. */
export function JoinForm() {
  const [type, setType] = useState<UserType>("student");
  return (
    <form action="/register" method="get" className="flex flex-col gap-5 sm:flex-row sm:items-end">
      <RoleSwitch value={type} onChange={setType} idPrefix="join-as" legend="Join as" tone="sky" />
      <button
        type="submit"
        className="press inline-flex min-h-12 items-center justify-center rounded-full bg-gold px-7 text-base font-bold text-navy-950 shadow-[0_10px_24px_-10px_rgba(250,182,0,0.7)] hover:bg-gold-200"
      >
        Create account
      </button>
    </form>
  );
}
