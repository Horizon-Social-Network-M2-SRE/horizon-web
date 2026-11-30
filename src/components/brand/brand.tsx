import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";

/** The Horizon University logo. Gold and white: always on a navy ground. */
export function Logo({ className = "", priority = false }: { className?: string; priority?: boolean }) {
  return (
    <Image
      src="/brand/horizon-logo.png"
      alt="Horizon University"
      width={690}
      height={155}
      priority={priority}
      className={`h-auto ${className}`}
    />
  );
}

/** Slim navy bar with the logo (home) and an optional action on the right. */
export function SkyHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="mx-auto flex h-16 w-full max-w-[1180px] items-center justify-between px-4 sm:h-20 sm:px-8">
      <Link href="/" aria-label="Horizon Social Network, home" className="press">
        <Logo priority className="w-[132px] sm:w-[156px]" />
      </Link>
      {children}
    </header>
  );
}

// Width of one character of Alfa Slab One, in em, rounded up (measured: 0.54 to 0.60).
const SLAB_EM_PER_CHAR = 0.62;

/**
 * One line of slab type cut along the horizon, as in the logo: gold above, the ground colour below.
 * Place it inside a `.horizon-band` so the cut lines up with the edge between sky and ground.
 *
 * It sizes itself to fill its column, never more: the parent must be a size container
 * (Tailwind `@container`), and `maxSize` caps it on wide columns.
 */
export function SplitHeading({
  text,
  as: Tag = "h1",
  maxSize,
  className = "",
  above,
  below,
  sunrise = false,
}: {
  text: string;
  as?: "h1" | "h2";
  maxSize: string;
  className?: string;
  above?: string;
  below?: string;
  sunrise?: boolean;
}) {
  const fit = `min(${maxSize}, calc(100cqi / ${(text.length * SLAB_EM_PER_CHAR).toFixed(2)}))`;
  const style = {
    fontSize: fit,
    ...(above && { "--above": above }),
    ...(below && { "--below": below }),
  } as CSSProperties;
  return (
    <Tag className={`split-heading ${sunrise ? "sunrise" : ""} ${className}`} style={style}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="split-top">
        {text}
      </span>
      <span aria-hidden="true" className="split-bottom">
        {text}
      </span>
    </Tag>
  );
}

/** Initials in a navy disc, standing in for a profile photo. */
export function Avatar({ name, className = "" }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full bg-navy text-sm font-bold text-gold ${className}`}
    >
      {initials}
    </span>
  );
}
