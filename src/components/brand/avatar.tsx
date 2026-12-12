"use client";

import { useState } from "react";

/**
 * A profile photo in a navy disc, or the person's initials when there is none or it fails to load
 * (a link that expired, a host that is down).
 */
export function Avatar({ name, src, className = "" }: { name: string; src?: string | null; className?: string }) {
  // The link that failed, not a boolean: a new src gets its own try.
  const [failed, setFailed] = useState<string | null>(null);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  const photo = src && src !== failed ? src : null;
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-navy text-sm font-bold text-gold ${className}`}
    >
      {photo ? (
        // A plain img, not next/image: avatarUrl can be on any https host (Google, or a link the
        // person saved), which next/image would need listed in advance.
        // no-referrer: Google's picture links can refuse requests that carry another site's referrer.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo}
          alt=""
          referrerPolicy="no-referrer"
          className="size-full object-cover"
          onError={() => setFailed(photo)}
        />
      ) : (
        initials
      )}
    </span>
  );
}
