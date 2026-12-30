import { readFileSync } from "node:fs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { compile } from "tailwindcss";
import { afterEach, expect, test, vi } from "vitest";
import AppLayout from "./layout";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/lib/auth", () => ({ restoreSession: () => Promise.resolve(true) }));
vi.mock("@/components/app-nav", () => ({ HeaderNav: () => null, TabBar: () => null }));
vi.mock("./sign-out-button", () => ({ SignOutButton: () => null }));

afterEach(() => {
  cleanup();
  document.head.replaceChildren();
});

/** Renders the layout with the real Tailwind rules of `main`. jsdom's window is 1024px wide: `lg` applies. */
async function renderLayout(children: React.ReactNode) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AppLayout>{children}</AppLayout>
    </QueryClientProvider>,
  );
  await screen.findByTestId("page");
  const tailwind = await compile('@import "tailwindcss";', {
    loadStylesheet: async (id) => ({ path: id, base: "", content: readFileSync("node_modules/tailwindcss/index.css", "utf8") }),
  });
  const style = document.createElement("style");
  style.textContent = tailwind.build([...screen.getByRole("main").classList]);
  document.head.append(style);
}

/** jsdom has no layout: the width a page may take is the smallest max-width from the page up to main. */
function maxWidth(page: HTMLElement) {
  const widths: number[] = [];
  for (let el = page; el.tagName !== "BODY"; el = el.parentElement!) {
    const value = getComputedStyle(el).maxWidth;
    if (value !== "none") widths.push(parseFloat(value));
    if (el.tagName === "MAIN") break;
  }
  return Math.min(...widths);
}

test("a page marked data-wide takes the full width", async () => {
  await renderLayout(<div data-wide data-testid="page" />);
  expect(maxWidth(screen.getByTestId("page"))).toBe(1180);
});

test("a page keeps the narrow column while Next keeps the feed hidden next to it", async () => {
  await renderLayout(
    <>
      <section data-testid="page" />
      <div data-wide style={{ display: "none" }} />
    </>,
  );
  expect(maxWidth(screen.getByTestId("page"))).toBe(640);
});
