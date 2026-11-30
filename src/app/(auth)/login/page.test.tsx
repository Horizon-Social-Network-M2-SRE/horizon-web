import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { json, mockApi } from "@/test/api-mock";
import LoginPage from "./page";

// The API client keeps a reference to fetch when it is created, so the mock must be in place
// before the page (and src/lib/api/client.ts) is imported: vi.hoisted runs first.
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

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

function renderLogin() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LoginPage />
    </QueryClientProvider>,
  );
}

test("shows one error message when the API answers 401", async () => {
  const api = mockApi(fetchMock);
  api.next(json(401, { detail: "Incorrect email or password" }));
  renderLogin();
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sara@horizon.test" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Incorrect email or password");

  // The request really went out, form-encoded, and the user was not sent to the feed.
  const [request] = api.calls();
  expect(request.url).toBe("http://localhost/api/auth/login");
  expect(request.headers.get("Content-Type")).toBe("application/x-www-form-urlencoded");
  expect(await request.text()).toBe("username=sara%40horizon.test&password=wrong-password");
  expect(replace).not.toHaveBeenCalled();
});

test("offers Google sign-in through the API when it is configured", async () => {
  mockApi(fetchMock, { google: true });
  renderLogin();
  const google = await screen.findByRole("link", { name: "Continue with Google" });
  expect(google.getAttribute("href")).toBe("http://localhost/api/auth/google/start");
});

test("hides Google sign-in when the API has no Google client", async () => {
  mockApi(fetchMock, { google: false });
  renderLogin();
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(screen.queryByRole("link", { name: "Continue with Google" })).toBeNull();
});

test("explains why Google sign-in was refused", async () => {
  mockApi(fetchMock, { google: true });
  window.history.replaceState(null, "", "/login?error=google_domain");
  renderLogin();
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Use your Horizon Google account (@horizon-tech.tn or @horizon-university.tn).",
  );
});
