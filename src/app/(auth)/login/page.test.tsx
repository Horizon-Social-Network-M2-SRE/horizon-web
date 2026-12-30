import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { json, mockApi, tooMany } from "@/test/api-mock";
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
  vi.useRealTimers();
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

// Too many attempts (#67)

// Only the countdown's clock is fake: Testing Library and TanStack Query keep their real timers.
const fakeClock = () => vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
const pass = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000));

const WHY = "Too many attempts from this network, which may include other people's.";
const button = () => screen.getByRole("button", { name: "Sign in" }) as HTMLButtonElement;

function signIn() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sara@horizon.test" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "right-password" } });
  fireEvent.click(button());
}

test("a 429 counts the wait down, keeps the button disabled until it ends, then the form works again", async () => {
  fakeClock();
  const api = mockApi(fetchMock);
  api.next(tooMany("30"));
  renderLogin();
  signIn();

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toBe(`${WHY} Try again in 30 seconds.`);
  expect(button().disabled).toBe(true);

  pass(1);
  const countdown = screen.getByText(`${WHY} Try again in 29 seconds.`);
  // A screen reader is not told every second: the countdown is hidden from it, its message stays.
  expect(countdown.getAttribute("aria-hidden")).toBe("true");
  expect(alert.textContent).toBe(`${WHY} Try again in 30 seconds.`);

  pass(28);
  expect(screen.getByText(`${WHY} Try again in 1 second.`)).toBeTruthy();
  // Enter in a field, or anything else that submits, does not get around the disabled button.
  fireEvent.submit(button().closest("form")!);
  expect(api.calls()).toHaveLength(1);
  expect(button().disabled).toBe(true);

  pass(1);
  expect(alert.textContent).toBe("You can try again now.");
  expect(button().disabled).toBe(false);
  expect(vi.getTimerCount()).toBe(0);

  api.next(json(200, { access_token: "t", token_type: "bearer", expires_in: 900 }));
  fireEvent.click(button());
  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/feed"));
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a 429 without Retry-After waits for a full window", async () => {
  mockApi(fetchMock).next(tooMany());
  renderLogin();
  signIn();
  expect((await screen.findByRole("alert")).textContent).toBe(`${WHY} Try again in 60 seconds.`);
});

test("leaving the page during the wait stops the countdown", async () => {
  fakeClock();
  mockApi(fetchMock).next(tooMany("30"));
  renderLogin();
  signIn();
  await screen.findByRole("alert");
  expect(vi.getTimerCount()).toBe(1);
  cleanup();
  expect(vi.getTimerCount()).toBe(0);
});
