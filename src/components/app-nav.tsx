"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, type NavItem } from "@/app/(app)/nav-items";

const isCurrent = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/**
 * The links in the header, from the `sm` breakpoint up. On a phone the tab bar takes over,
 * unless there is no bar (a single page): then the link stays in the header.
 */
export function HeaderNav({ items = NAV_ITEMS }: { items?: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className={`items-center gap-1 ${items.length > 1 ? "hidden sm:flex" : "flex"}`}>
      {items.map(({ href, label }) => {
        const current = isCurrent(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={`press inline-flex min-h-11 items-center rounded-full px-4 text-sm font-bold text-white underline-offset-4 ${
              current ? "bg-navy-700" : "hover:underline"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * The tab bar at the bottom of a phone screen, within thumb reach. Tabs are 56px tall (`min-h-14`), above the 44px minimum touch target.
 * With a single page there is nothing to switch between, so no bar is drawn.
 *
 * Both read the list themselves: the icons are functions, which a server layout cannot pass to a client component.
 */
export function TabBar({ items = NAV_ITEMS }: { items?: NavItem[] }) {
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
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={`press flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-bold ${
                  current ? "text-gold" : "text-navy-100"
                }`}
              >
                <Icon className="size-6" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
