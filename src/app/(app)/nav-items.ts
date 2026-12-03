import type { ComponentType } from "react";
import { FeedIcon } from "@/components/brand/icons";

export type NavItem = { href: string; label: string; icon: ComponentType<{ className?: string }> };

/**
 * The signed-in navigation. Add a page here when its route exists, and only then: nothing links to a 404.
 * Profile (S2-06) and People (S2-07) add their entry when they land.
 */
export const NAV_ITEMS: NavItem[] = [{ href: "/feed", label: "Feed", icon: FeedIcon }];
