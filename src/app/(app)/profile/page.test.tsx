import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { components } from "@/lib/api/schema";
import { clearSession, login } from "@/lib/auth";
import { json, mockApi } from "@/test/api-mock";
import { SessionGate } from "../session-gate";
import ProfilePage from "./page";

// The API client keeps a reference to fetch when it is created: the mock must exist first.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  globalThis.fetch = mock;
  return mock;
});

// One router object, as in Next.js: effects that depend on it do not run again on each render.
const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

// Fixtures typed with the generated schemas: a field renamed in the contract breaks these tests.
const student: components["schemas"]["StudentMe"] = {
  id: "u1",
  firstName: "Sara",
  lastName: "Demo",
  email: "sara.demo@horizon.example",
  userType: "student",
  major: "Computer Science",
};
const staff: components["schemas"]["StaffMe"] = {
  id: "u2",
  firstName: "Omar",
  lastName: "Trabelsi",
  email: "omar.demo@horizon.example",
  userType: "staff",
  adminRole: "Registrar's office",
};
const teacher: components["schemas"]["TeacherMe"] = {
  id: "u3",
  firstName: "Lina",
  lastName: "Haddad",
  email: "lina.demo@horizon.example",
  userType: "teacher",
  speciality: "DevOps",
};

// A block body: mockReset() returns the mock, and a function returned from beforeEach runs as a cleanup.
beforeEach(() => {
  fetchMock.mockReset();
  router.replace.mockReset();
  clearSession();
});
afterEach(cleanup);

function renderProfile() {
  // No automatic retries in tests: an error shows at once.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ProfilePage />
    </QueryClientProvider>,
  );
}

test("shows a loading state until the profile arrives", async () => {
  let answer!: (response: Response) => void;
  fetchMock.mockImplementation(() => new Promise<Response>((resolve) => (answer = resolve)));
  renderProfile();

  expect(screen.getByRole("status").textContent).toBe("Loading your profile…");

  answer(json(200, student));
  expect(await screen.findByText("Sara Demo")).toBeTruthy();
  expect(screen.queryByRole("status")).toBeNull();
});

test("shows an error at once (no automatic retry), and Try again loads the profile", async () => {
  const api = mockApi(fetchMock);
  // What the backend answers today: the route exists in the contract but is not implemented.
  api.next(json(501, { detail: "Not implemented yet" }), json(200, student));
  renderProfile();

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("Your profile could not be loaded.");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(await screen.findByText("Sara Demo")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(api.calls()).toHaveLength(2);
});

test("a student sees name, type and major", async () => {
  mockApi(fetchMock).next(json(200, student));
  renderProfile();

  expect(await screen.findByText("Sara Demo")).toBeTruthy();
  expect(screen.getByText("Student")).toBeTruthy();
  expect(screen.getByText("Major").nextElementSibling?.textContent).toBe("Computer Science");
});

test("shows the profile photo when the account has one (a Google picture, #43 in horizon-backend)", async () => {
  const avatarUrl = "https://lh3.googleusercontent.com/a/sara=s96-c";
  mockApi(fetchMock).next(json(200, { ...student, avatarUrl }));
  renderProfile();

  expect(await screen.findByText("Sara Demo")).toBeTruthy();
  expect(document.querySelector("img[src]")?.getAttribute("src")).toBe(avatarUrl);
});

test("shows the initials when the account has no photo", async () => {
  mockApi(fetchMock).next(json(200, { ...student, avatarUrl: null }));
  renderProfile();

  expect(await screen.findByText("Sara Demo")).toBeTruthy();
  expect(document.querySelector("img[src*='googleusercontent']")).toBeNull();
  expect(screen.getByText("SD")).toBeTruthy();
});

test("a staff member sees name, type and admin role", async () => {
  mockApi(fetchMock).next(json(200, staff));
  renderProfile();

  expect(await screen.findByText("Omar Trabelsi")).toBeTruthy();
  expect(screen.getByText("Staff")).toBeTruthy();
  expect(screen.getByText("Admin role").nextElementSibling?.textContent).toBe("Registrar's office");
});

test("a teacher sees name, type and speciality", async () => {
  mockApi(fetchMock).next(json(200, teacher));
  renderProfile();

  expect(await screen.findByText("Lina Haddad")).toBeTruthy();
  expect(screen.getByText("Teacher")).toBeTruthy();
  expect(screen.getByText("Speciality").nextElementSibling?.textContent).toBe("DevOps");
});

test("asks GET /users/me with the session's access token", async () => {
  const api = mockApi(fetchMock);
  api.next(json(200, { access_token: "token-123", token_type: "bearer", expires_in: 900 }), json(200, student));
  await login("sara.demo@horizon.example", "Demo-pass-123");
  renderProfile();

  expect(await screen.findByText("Sara Demo")).toBeTruthy();
  const request = api.calls()[1];
  expect(request.method).toBe("GET");
  expect(request.url).toBe("http://localhost/api/users/me");
  expect(request.headers.get("Authorization")).toBe("Bearer token-123");
});

test("the loaded profile links to the edit page", async () => {
  mockApi(fetchMock).next(json(200, student));
  renderProfile();

  const link = await screen.findByRole("link", { name: "Edit profile" });
  expect(link.getAttribute("href")).toBe("/profile/edit");
});

test("a profile with a bio shows it, line breaks kept", async () => {
  mockApi(fetchMock).next(json(200, { ...student, bio: "Final-year student.\nInto SRE." }));
  renderProfile();

  expect(await screen.findByText("Sara Demo")).toBeTruthy();
  const bio = screen.getByText("Bio").nextElementSibling;
  expect(bio?.textContent).toBe("Final-year student.\nInto SRE.");
  expect(bio?.className).toContain("whitespace-pre-line");
});

test("a profile without a bio shows no Bio label", async () => {
  mockApi(fetchMock).next(json(200, student));
  renderProfile();

  expect(await screen.findByText("Sara Demo")).toBeTruthy();
  expect(screen.queryByText("Bio")).toBeNull();
});

// An expired access token (401), in the signed-in layout's gate, which sends to /login.
const token = (value: string) => json(200, { access_token: value, token_type: "bearer", expires_in: 900 });
const sent = (requests: Request[]) =>
  requests.map((r) => `${r.method} ${new URL(r.url).pathname} ${r.headers.get("Authorization") ?? "-"}`);

function renderInGate() {
  // The page's own retry rule applies (a 503 is retried twice), without the waits between retries.
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
      <SessionGate>
        <ProfilePage />
      </SessionGate>
    </QueryClientProvider>,
  );
}

test("a 401 refreshes the session once, then the profile shows", async () => {
  const api = mockApi(fetchMock);
  api.next(token("old"), json(401, { detail: "Invalid token" }), token("new"), json(200, student));
  renderInGate();

  expect(await screen.findByText("Sara Demo")).toBeTruthy();
  expect(sent(api.calls())).toEqual([
    "POST /api/auth/refresh -",
    "GET /api/users/me Bearer old",
    "POST /api/auth/refresh -",
    "GET /api/users/me Bearer new",
  ]);
  expect(router.replace).not.toHaveBeenCalled();
});

test("a 401 that the refresh cannot fix goes to /login, without an error screen", async () => {
  const api = mockApi(fetchMock);
  api.next(token("old"), json(401, { detail: "Invalid token" }), json(401, { detail: "No refresh token" }));
  renderInGate();

  await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
  // Leave the failed query the time to show an error, if it did.
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(api.calls()).toHaveLength(3);
});

test("a 401 whose refresh answers 503 shows the error with Try again, not /login", async () => {
  const api = mockApi(fetchMock);
  const expired = () => json(401, { detail: "Invalid token" });
  const down = () => json(503, { detail: "Sessions store unavailable" });
  // The first try and its two automatic retries.
  api.next(token("old"), expired(), down(), expired(), down(), expired(), down());
  renderInGate();

  expect((await screen.findByRole("alert")).textContent).toContain("Your profile could not be loaded.");
  expect(router.replace).not.toHaveBeenCalled();

  api.next(expired(), token("new"), json(200, student));
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Sara Demo")).toBeTruthy();
  expect(router.replace).not.toHaveBeenCalled();
});
