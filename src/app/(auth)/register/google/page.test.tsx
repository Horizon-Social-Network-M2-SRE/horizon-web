import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import GoogleSignupPage from "./page";

const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  globalThis.fetch = mock;
  return mock;
});

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <GoogleSignupPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  replace.mockReset();
});
afterEach(cleanup);

test("prefills Google's name, sends the chosen role, never the email, and opens the feed", async () => {
  fetchMock
    .mockResolvedValueOnce(json(200, { email: "nour.saidi@horizon-tech.tn", firstName: "Nour", lastName: "Saidi" }))
    .mockResolvedValueOnce(json(201, { access_token: "token", token_type: "bearer", expires_in: 900 }));
  renderPage();

  expect(await screen.findByText("nour.saidi@horizon-tech.tn")).toBeTruthy();
  expect((screen.getByLabelText("First name") as HTMLInputElement).value).toBe("Nour");
  fireEvent.click(screen.getByLabelText("Teacher"));
  fireEvent.change(screen.getByLabelText("Speciality"), { target: { value: "Networks" } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));

  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/feed"));
  const request = fetchMock.mock.calls[1][0] as Request;
  expect(request.url).toBe("http://localhost/api/auth/google/signup");
  expect(await request.json()).toEqual({ firstName: "Nour", lastName: "Saidi", userType: "teacher", speciality: "Networks" });
});

test("an expired Google sign-up sends the person back to sign in", async () => {
  fetchMock.mockResolvedValueOnce(json(404, { detail: "No Google sign-up in progress" }));
  renderPage();

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "This Google sign-up expired or was already used.");
  expect(screen.getByRole("link", { name: "Back to sign in" }).getAttribute("href")).toBe("/login");
});
