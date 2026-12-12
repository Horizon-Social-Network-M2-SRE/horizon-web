import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Activity } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { json, mockApi } from "@/test/api-mock";
import { SignOutButton } from "./sign-out-button";

// The API client keeps a reference to fetch when it is created: the mock must exist first.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  globalThis.fetch = mock;
  return mock;
});

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

beforeEach(() => {
  fetchMock.mockReset();
  replace.mockReset();
});
afterEach(cleanup);

// The signed-in layout as Next 16 keeps it with cacheComponents: hidden, not unmounted, on /login.
function Layout({ client, mode }: { client: QueryClient; mode: "visible" | "hidden" }) {
  return (
    <QueryClientProvider client={client}>
      <Activity mode={mode}>
        <SignOutButton />
      </Activity>
    </QueryClientProvider>
  );
}

async function signOut(client: QueryClient) {
  mockApi(fetchMock).next(new Response(null, { status: 204 }));
  const view = render(<Layout client={client} mode="visible" />);
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(screen.getByRole("button", { name: "Signing out…" })).toHaveProperty("disabled", true);
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  return view;
}

test("signing out, then in again, shows a working Sign out button (#38)", async () => {
  const client = new QueryClient();
  const view = await signOut(client);

  // On /login the layout is hidden; the next sign-in shows it again.
  act(() => view.rerender(<Layout client={client} mode="hidden" />));
  act(() => view.rerender(<Layout client={client} mode="visible" />));

  const button = screen.getByRole("button", { name: "Sign out" });
  expect(button).toHaveProperty("disabled", false);
});

test("signing out forgets what the signed-in pages loaded", async () => {
  const client = new QueryClient();
  client.setQueryData(["users", "me"], { firstName: "Ada" });
  await signOut(client);
  expect(client.getQueryData(["users", "me"])).toBeUndefined();
});

test("a failed logout request still signs out here", async () => {
  const client = new QueryClient();
  mockApi(fetchMock).next(json(500, { detail: "down" }));
  render(<Layout client={client} mode="visible" />);
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
});
