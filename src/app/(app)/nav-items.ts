import type { ComponentType } from "react";
import { FeedIcon, InboxIcon, ProfileIcon, SearchIcon } from "@/components/brand/icons";

export type NavItem = { href: string; label: string; icon: ComponentType<{ className?: string }> };

/**
 * The signed-in navigation. Add a page here when its route exists, and only then: nothing links to a 404.
 */
export const NAV_ITEMS: NavItem[] = [
  { href: "/feed", label: "Feed", icon: FeedIcon },
  { href: "/people", label: "People", icon: SearchIcon },
  { href: "/requests", label: "Requests", icon: InboxIcon },
  { href: "/profile", label: "Profile", icon: ProfileIcon },
];
