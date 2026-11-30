import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import RegisterPage from "./page";

// The API client keeps a reference to fetch when it is created, so the mock must be in place
// before the page (and src/lib/api/client.ts) is imported: vi.hoisted runs first.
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

const ROLE_LABELS = { student: "Student", teacher: "Teacher", staff: "Staff" } as const;

function fillAndSubmit(fields: Record<string, string>, userType: keyof typeof ROLE_LABELS = "student") {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RegisterPage />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByLabelText(ROLE_LABELS[userType]));
  for (const [label, value] of Object.entries(fields)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
}

const SARA = {
  "First name": "Sara",
  "Last name": "Ben Ali",
  Email: "sara@example.com",
  Password: "demo pass 123",
};

beforeEach(() => {
  fetchMock.mockReset();
  replace.mockReset();
});

// Vitest runs without globals here, so Testing Library does not unmount between tests by itself.
afterEach(cleanup);

test("creates the account, signs in and opens the feed", async () => {
  fetchMock
    .mockResolvedValueOnce(json(201, { id: "6b0cb083ef5fdff7cd36a482", userType: "student" }))
    .mockResolvedValueOnce(json(200, { access_token: "token", token_type: "bearer", expires_in: 900 }));

  fillAndSubmit({ ...SARA, Major: "SRE" });

  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/feed"));
  const [registerRequest, loginRequest] = fetchMock.mock.calls.map((call) => call[0] as Request);
  expect(registerRequest.url).toBe("http://localhost/api/auth/register");
  expect(await registerRequest.json()).toEqual({
    firstName: "Sara",
    lastName: "Ben Ali",
    email: "sara@example.com",
    password: "demo pass 123",
    userType: "student",
    major: "SRE",
  });
  // Register does not sign in: the page logs in next with the same credentials.
  expect(loginRequest.url).toBe("http://localhost/api/auth/login");
  expect(await loginRequest.text()).toBe("username=sara%40example.com&password=demo+pass+123");
});

test("sends only the field of the chosen user type", async () => {
  fetchMock.mockResolvedValueOnce(json(409, { detail: "Email already registered" }));

  fillAndSubmit({ ...SARA, "Admin role": "Registrar" }, "staff");

  await screen.findByRole("alert");
  const body = await (fetchMock.mock.calls[0][0] as Request).json();
  expect(body).toMatchObject({ userType: "staff", adminRole: "Registrar" });
  expect(body).not.toHaveProperty("major");
});

test("says when the email is already registered", async () => {
  fetchMock.mockResolvedValueOnce(json(409, { detail: "Email already registered" }));

  fillAndSubmit({ ...SARA, Major: "SRE" });

  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "An account with this email already exists.",
  );
  expect(fetchMock).toHaveBeenCalledTimes(1); // no sign-in attempt
  expect(replace).not.toHaveBeenCalled();
});

test("shows the server's message when a field is refused", async () => {
  const msg = "value is not a valid email address: The part after the @-sign is a special-use or reserved name";
  fetchMock.mockResolvedValueOnce(json(422, { detail: [{ loc: ["body", "student", "email"], msg, type: "value_error" }] }));

  fillAndSubmit({ ...SARA, Email: "sara@horizon.test", Major: "SRE" });

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", `Check the form: ${msg}`);
  expect(replace).not.toHaveBeenCalled();
});

test("does not call the API when a field is empty", async () => {
  fillAndSubmit(SARA); // no major

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Fill in every field.");
  expect(fetchMock).not.toHaveBeenCalled();
});
