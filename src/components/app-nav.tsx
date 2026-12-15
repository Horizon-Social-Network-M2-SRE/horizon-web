"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, type NavItem } from "@/app/(app)/nav-items";
import { usePendingRequestsBadge } from "@/lib/use-pending-requests";

const isCurrent = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** Badge text per link href, e.g. { "/requests": "3" }. A link without an entry has no badge. */
export type NavBadges = Partial<Record<string, string>>;

/** The badges of the signed-in navigation: today, the requests waiting for an answer. */
function useNavBadges(): NavBadges {
  const pending = usePendingRequestsBadge();
  return pending ? { "/requests": pending } : {};
}

/** The badge drawn on a link. Hidden from screen readers: the link's `aria-label` says it instead. */
function Badge({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-testid="nav-badge"
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-gold px-1.5 text-xs font-bold tabular-nums text-navy-950 ${className}`}
    >
      {text}
    </span>
  );
}

/**
 * What a screen reader hears for a link with a badge: "Requests, 3 pending", not "3 Requests". An
 * aria-label, not visually hidden text: browsers put a space where hidden text starts ("Requests , 3").
 */
const nameWith = (label: string, badge: string | undefined) => (badge ? `${label}, ${badge} pending` : undefined);

/**
 * The links in the header, from the `sm` breakpoint up. On a phone the tab bar takes over,
 * unless there is no bar (a single page): then the link stays in the header.
 */
export function HeaderNavView({ items = NAV_ITEMS, badges = {} }: { items?: NavItem[]; badges?: NavBadges }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className={`items-center gap-1 ${items.length > 1 ? "hidden sm:flex" : "flex"}`}>
      {items.map(({ href, label }) => {
        const current = isCurrent(pathname, href);
        const badge = badges[href];
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            aria-label={nameWith(label, badge)}
            className={`press inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-bold text-white underline-offset-4 ${
              current ? "bg-navy-700" : "hover:underline"
            }`}
          >
            {label}
            {badge ? <Badge text={badge} /> : null}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * The tab bar at the bottom of a phone screen, within thumb reach. Tabs are 56px tall (`min-h-14`), above the 44px minimum touch target.
 * With a single page there is nothing to switch between, so no bar is drawn.
 */
export function TabBarView({ items = NAV_ITEMS, badges = {} }: { items?: NavItem[]; badges?: NavBadges }) {
  const pathname = usePathname();
  if (items.length < 2) return null;
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-navy-700 bg-navy pb-[env(safe-area-inset-bottom)] sm:hidden"
    >
      <ul className="mx-auto flex max-w-2xl">
        {items.map(({ href, label, icon: Icon }) => {
          const current = isCurrent(pathname, href);
          const badge = badges[href];
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                aria-label={nameWith(label, badge)}
                className={`press flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-bold ${
                  current ? "text-gold" : "text-navy-100"
                }`}
              >
                <span className="relative">
                  <Icon className="size-6" />
                  {badge ? <Badge text={badge} className="absolute -right-3 -top-1.5 ring-2 ring-navy" /> : null}
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Both read the list and the badges themselves: the icons are functions, which a server layout
 * cannot pass to a client component, and the badges come from a query.
 */
export function HeaderNav() {
  return <HeaderNavView badges={useNavBadges()} />;
}

export function TabBar() {
  return <TabBarView badges={useNavBadges()} />;
}
