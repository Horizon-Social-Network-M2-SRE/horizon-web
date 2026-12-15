import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { NavItem } from "@/app/(app)/nav-items";
import { HeaderNavView as HeaderNav, TabBarView as TabBar } from "./app-nav";

const pathname = vi.hoisted(() => ({ current: "/feed" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

const Icon = () => <svg aria-hidden="true" />;
const three: NavItem[] = [
  { href: "/feed", label: "Feed", icon: Icon },
  { href: "/people", label: "People", icon: Icon },
  { href: "/profile", label: "Profile", icon: Icon },
];

afterEach(() => {
  cleanup();
  pathname.current = "/feed";
});

test("the tab bar marks the current page and links every page", () => {
  pathname.current = "/people/requests";
  render(<TabBar items={three} />);
  const bar = within(screen.getByRole("navigation", { name: "Main" }));

  expect(bar.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/feed", "/people", "/profile"]);
  expect(bar.getByRole("link", { name: "People" }).getAttribute("aria-current")).toBe("page");
  expect(bar.getByRole("link", { name: "Feed" }).getAttribute("aria-current")).toBeNull();
});

test("tabs use min-h-14 (56px), above the 44px minimum touch target", () => {
  render(<TabBar items={three} />);
  for (const link of screen.getAllByRole("link")) expect(link.className).toContain("min-h-14");
});

test("no tab bar is drawn for a single page", () => {
  const { container } = render(<TabBar items={three.slice(0, 1)} />);
  expect(container.firstChild).toBeNull();
});

test("the header links mark the current page", () => {
  render(<HeaderNav items={three} />);
  expect(screen.getByRole("link", { name: "Feed" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("link", { name: "Profile" }).getAttribute("aria-current")).toBeNull();
});

test("the header links hide on a phone when the tab bar takes over, and stay when there is none", () => {
  const { rerender } = render(<HeaderNav items={three} />);
  expect(screen.getByRole("navigation", { name: "Main" }).className).toContain("hidden sm:flex");

  rerender(<HeaderNav items={three.slice(0, 1)} />);
  expect(screen.getByRole("navigation", { name: "Main" }).className).not.toContain("hidden");
});

const four: NavItem[] = [...three, { href: "/requests", label: "Requests", icon: Icon }];

test("a badge on Requests, read after the label by a screen reader", () => {
  render(<HeaderNav items={four} badges={{ "/requests": "3" }} />);
  expect(screen.getByRole("link", { name: "Requests, 3 pending" })).toBeTruthy();
  expect(screen.getByTestId("nav-badge").textContent).toBe("3");
  expect(screen.getByTestId("nav-badge").getAttribute("aria-hidden")).toBe("true");
  expect(screen.getByRole("link", { name: "Feed" })).toBeTruthy(); // the others have none
});

test("the tab bar shows the same badge on the icon, the label first for a screen reader", () => {
  render(<TabBar items={four} badges={{ "/requests": "50+" }} />);
  const bar = within(screen.getByRole("navigation", { name: "Main" }));
  expect(bar.getByRole("link", { name: "Requests, 50+ pending" })).toBeTruthy();
  expect(bar.getByTestId("nav-badge").textContent).toBe("50+");
});

test("no badge when there is nothing to show", () => {
  render(<HeaderNav items={four} />);
  expect(screen.queryByTestId("nav-badge")).toBeNull();
  expect(screen.getByRole("link", { name: "Requests" })).toBeTruthy();
});
