import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { json, mockApi, tooMany } from "@/test/api-mock";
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

let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  fetchMock.mockReset();
  replace.mockReset();
  api = mockApi(fetchMock);
});

// Vitest runs without globals here, so Testing Library does not unmount between tests by itself.
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test("creates the account, signs in and opens the feed", async () => {
  api.next(
    json(201, { id: "6b0cb083ef5fdff7cd36a482", userType: "student" }),
    json(200, { access_token: "token", token_type: "bearer", expires_in: 900 }),
  );

  fillAndSubmit({ ...SARA, Major: "SRE" });

  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/feed"));
  const [registerRequest, loginRequest] = api.calls();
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
  api.next(json(409, { detail: "Email already registered" }));

  fillAndSubmit({ ...SARA, "Admin role": "Registrar" }, "staff");

  await screen.findByRole("alert");
  const body = await api.calls()[0].json();
  expect(body).toMatchObject({ userType: "staff", adminRole: "Registrar" });
  expect(body).not.toHaveProperty("major");
});

test("says when the email is already registered", async () => {
  api.next(json(409, { detail: "Email already registered" }));

  fillAndSubmit({ ...SARA, Major: "SRE" });

  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "An account with this email already exists.",
  );
  expect(api.calls()).toHaveLength(1); // no sign-in attempt
  expect(replace).not.toHaveBeenCalled();
});

test("shows the server's message when a field is refused", async () => {
  const msg = "value is not a valid email address: The part after the @-sign is a special-use or reserved name";
  api.next(json(422, { detail: [{ loc: ["body", "student", "email"], msg, type: "value_error" }] }));

  fillAndSubmit({ ...SARA, Email: "sara@horizon.test", Major: "SRE" });

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", `Check the form: ${msg}`);
  expect(replace).not.toHaveBeenCalled();
});

test("does not call the API when a field is empty", async () => {
  fillAndSubmit(SARA); // no major

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Fill in every field.");
  expect(api.calls()).toHaveLength(0);
});

// ---------- live hints (#39) ----------

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RegisterPage />
    </QueryClientProvider>,
  );
}

const hint = () => screen.getByRole("listitem");

test("the password rule shows whether it is met while typing", () => {
  renderPage();
  expect(hint().textContent).toBe("•At least 8 characters"); // neutral before typing

  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "short" } });
  expect(hint().textContent).toBe("✕At least 8 characters: not yet");
  expect(hint().className).toContain("text-alert");

  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "long enough" } });
  expect(hint().textContent).toBe("✓At least 8 characters: done");
  expect(hint().className).toContain("text-success");
});

test("the password hint is announced and linked to the field", () => {
  renderPage();
  const list = document.getElementById("password-hint");
  expect(list?.getAttribute("aria-live")).toBe("polite");
  expect(screen.getByLabelText("Password").getAttribute("aria-describedby")).toBe("password-hint");
});

test("a password over the API's 128 characters lists that rule and is not sent", async () => {
  fillAndSubmit({ ...SARA, Password: "x".repeat(129), Major: "SRE" });

  expect(screen.getByText("At most 128 characters")).toBeTruthy();
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Check the password rules.");
  expect(screen.getByLabelText("Password").getAttribute("aria-invalid")).toBe("true");
  expect(api.calls()).toHaveLength(0);
});

test("an invalid email shows its error under the field once the field is left", () => {
  renderPage();
  const email = screen.getByLabelText("Email");
  fireEvent.change(email, { target: { value: "sara@" } });
  expect(screen.queryByText(/Enter a valid email/)).toBeNull(); // not while typing

  fireEvent.blur(email);
  const error = screen.getByText("Enter a valid email address, like name@horizon-tech.tn.");
  expect(email.getAttribute("aria-invalid")).toBe("true");
  expect(email.getAttribute("aria-describedby")).toBe(error.id);

  fireEvent.change(email, { target: { value: "sara@horizon-tech.tn" } });
  expect(screen.queryByText(/Enter a valid email/)).toBeNull();
  expect(email.getAttribute("aria-invalid")).toBeNull();
});

test("an empty email is flagged when the form is sent", () => {
  fillAndSubmit({ "First name": "Sara", "Last name": "Ben Ali", Password: "demo pass 123", Major: "SRE" });

  expect(screen.getByText("Enter your email address.")).toBeTruthy();
  expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
  expect(api.calls()).toHaveLength(0);
});

// ---------- too many attempts (#67) ----------

// Only the countdown's clock is fake: Testing Library and TanStack Query keep their real timers.
const fakeClock = () => vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
const pass = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000));

const WHY = "Too many attempts from this network, which may include other people's.";
const createButton = () => screen.getByRole("button", { name: "Create account" }) as HTMLButtonElement;

test("a 429 shows the wait, keeps what was typed, and the button comes back by itself", async () => {
  fakeClock();
  api.next(tooMany("12"));
  fillAndSubmit({ ...SARA, Major: "SRE" });

  expect((await screen.findByRole("alert")).textContent).toBe(`${WHY} Try again in 12 seconds.`);
  expect(createButton().disabled).toBe(true);
  expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("sara@example.com");

  pass(11);
  expect(createButton().disabled).toBe(true);
  pass(1);
  expect(createButton().disabled).toBe(false);
  expect(screen.getByRole("alert").textContent).toBe("You can try again now.");
  expect(api.calls()).toHaveLength(1); // nothing was sent by itself
});

test("a 429 on the sign-in after the account was created says that the account exists", async () => {
  fakeClock();
  api.next(json(201, { id: "6b0cb083ef5fdff7cd36a482", userType: "student" }), tooMany("12"));
  fillAndSubmit({ ...SARA, Major: "SRE" });

  expect((await screen.findByRole("alert")).textContent).toBe(
    `Your account was created. ${WHY} You can continue in 12 seconds.`,
  );
  pass(12);
  expect(screen.getByRole("alert").textContent).toBe("Your account was created. You can sign in now.");
  expect(replace).not.toHaveBeenCalled();
});
