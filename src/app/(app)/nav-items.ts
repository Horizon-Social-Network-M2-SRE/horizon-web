import type { ComponentType } from "react";
import { FeedIcon, ProfileIcon } from "@/components/brand/icons";

export type NavItem = { href: string; label: string; icon: ComponentType<{ className?: string }> };

/**
 * The signed-in navigation. Add a page here when its route exists, and only then: nothing links to a 404.
 * People (S2-07) adds its entry when it lands.
 */
export const NAV_ITEMS: NavItem[] = [
  { href: "/feed", label: "Feed", icon: FeedIcon },
  { href: "/profile", label: "Profile", icon: ProfileIcon },
];
