import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { components } from "@/lib/api/schema";
import { clearSession } from "@/lib/auth";
import { json, mockApi } from "@/test/api-mock";
import { SessionGate } from "../../session-gate";
import { ME_KEY, type Me } from "../me";
import EditProfilePage from "./page";

// The API client keeps a reference to fetch when it is created: the mock must exist first.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  globalThis.fetch = mock;
  return mock;
});

// One router object, as in Next.js: effects that depend on it do not run again on each render.
const { push, replace, router } = vi.hoisted(() => {
  const router = { push: vi.fn(), replace: vi.fn() };
  return { ...router, router };
});
vi.mock("next/navigation", () => ({ useRouter: () => router }));

// Fixtures typed with the generated schemas: a field renamed in the contract breaks these tests.
const student: components["schemas"]["StudentMe"] = {
  id: "u1",
  firstName: "Sara",
  lastName: "Demo",
  email: "sara.demo@horizon.example",
  userType: "student",
  major: "Computer Science",
  bio: "Second-year student",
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
  push.mockReset();
  replace.mockReset();
  clearSession();
});
afterEach(cleanup);

/** Renders the page with the profile already in the cache, as after a visit to /profile. */
function renderEdit(me: Me = student) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(ME_KEY, me);
  render(
    <QueryClientProvider client={client}>
      <EditProfilePage />
    </QueryClientProvider>,
  );
  return client;
}

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));

test("the form is prefilled from the cached profile, without email or user type", () => {
  const api = mockApi(fetchMock);
  renderEdit();

  expect(field("First name").value).toBe("Sara");
  expect(field("Last name").value).toBe("Demo");
  expect(field("Major").value).toBe("Computer Science");
  expect(field("Bio").value).toBe("Second-year student");
  expect(field("Avatar URL").value).toBe("");
  expect(screen.queryByLabelText(/email/i)).toBeNull();
  expect(screen.queryByLabelText(/type/i)).toBeNull();
  // Read from the cache: no GET /users/me.
  expect(api.calls()).toHaveLength(0);
});

test.each([
  ["student", student, "Major", "Computer Science"],
  ["staff", staff, "Admin role", "Registrar's office"],
  ["teacher", teacher, "Speciality", "DevOps"],
] as const)("a %s edits only their own type field", (_, me, label, value) => {
  renderEdit(me);

  expect(field(label).value).toBe(value);
  for (const other of ["Major", "Admin role", "Speciality"].filter((l) => l !== label)) {
    expect(screen.queryByLabelText(other)).toBeNull();
  }
});

test("sends only the changed fields, trimmed, with PATCH /users/me", async () => {
  const api = mockApi(fetchMock);
  api.next(json(200, { ...student, lastName: "Ben Salah", bio: "Into SRE" }));
  renderEdit();

  type("Last name", "  Ben Salah ");
  type("Bio", "Into SRE");
  type("First name", "Sara "); // the same value once trimmed: not sent
  save();

  await vi.waitFor(() => expect(push).toHaveBeenCalled());
  const request = api.calls()[0];
  expect(request.method).toBe("PATCH");
  expect(request.url).toBe("http://localhost/api/users/me");
  expect(await request.json()).toEqual({ lastName: "Ben Salah", bio: "Into SRE" });
});

test("an emptied bio is sent as null (removed); the own type field uses its API name", async () => {
  const api = mockApi(fetchMock);
  api.next(json(200, { ...student, major: "Data Science", bio: undefined }));
  renderEdit();

  type("Bio", "   ");
  type("Major", "Data Science");
  save();

  await vi.waitFor(() => expect(push).toHaveBeenCalled());
  expect(await api.calls()[0].json()).toEqual({ major: "Data Science", bio: null });
});

test("on success, updates the cached profile and goes back to /profile", async () => {
  const updated: Me = { ...student, firstName: "Sarra" };
  mockApi(fetchMock).next(json(200, updated));
  const client = renderEdit();

  type("First name", "Sarra");
  save();

  await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/profile"));
  expect(client.getQueryData(ME_KEY)).toEqual(updated);
});

test("while saving, the button is disabled and reads Saving…", async () => {
  let answer!: (response: Response) => void;
  fetchMock.mockImplementation(() => new Promise<Response>((resolve) => (answer = resolve)));
  renderEdit();

  type("Bio", "New bio");
  save();

  const button = await screen.findByRole("button", { name: "Saving…" });
  expect((button as HTMLButtonElement).disabled).toBe(true);
  answer(json(200, { ...student, bio: "New bio" }));
  await vi.waitFor(() => expect(push).toHaveBeenCalled());
});

test("nothing changed: no request, back to /profile", () => {
  const api = mockApi(fetchMock);
  renderEdit();

  save();

  expect(api.calls()).toHaveLength(0);
  expect(push).toHaveBeenCalledWith("/profile");
});

test("client-side checks match the API limits, and nothing is sent", () => {
  const api = mockApi(fetchMock);
  renderEdit();

  type("First name", "   ");
  type("Bio", "x".repeat(501));
  type("Avatar URL", "javascript:alert(1)");
  save();

  expect(screen.getByText("First name cannot be empty.")).toBeTruthy();
  expect(screen.getByText("Bio can be at most 500 characters.")).toBeTruthy();
  expect(screen.getByText("Avatar URL must start with http:// or https://.")).toBeTruthy();
  expect(field("First name").getAttribute("aria-invalid")).toBe("true");
  expect(api.calls()).toHaveLength(0);
});

test("a 422 shows the API's message next to the form and marks the field", async () => {
  mockApi(fetchMock).next(
    json(422, {
      detail: [{ type: "value_error", loc: ["body", "avatarUrl"], msg: "Value error, must be an http or https URL" }],
    }),
  );
  renderEdit();

  // Passes the client-side check: the refusal comes from the API.
  type("Avatar URL", "https://cdn.example/avatar.png");
  save();

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toBe("Avatar URL: must be an http or https URL");
  expect(field("Avatar URL").getAttribute("aria-invalid")).toBe("true");
  expect(push).not.toHaveBeenCalled();
});

test("a 503 says to try again, and Save again works", async () => {
  const api = mockApi(fetchMock);
  api.next(
    json(503, { detail: "Sessions store unavailable" }),
    json(200, { ...student, bio: "New bio" }),
  );
  renderEdit();

  type("Bio", "New bio");
  save();

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("Horizon is busy right now. Your changes were not saved");
  save();
  await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/profile"));
  expect(api.calls()).toHaveLength(2);
});

test("no answer at all (network) says the changes were not saved", async () => {
  fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
  renderEdit();

  type("Bio", "New bio");
  save();

  expect((await screen.findByRole("alert")).textContent).toContain("We could not reach Horizon.");
});

// An expired access token (401), in the signed-in layout's gate, which sends to /login.
const token = (value: string) => json(200, { access_token: value, token_type: "bearer", expires_in: 900 });
const sent = (requests: Request[]) =>
  requests.map((r) => `${r.method} ${new URL(r.url).pathname} ${r.headers.get("Authorization") ?? "-"}`);

async function renderEditInGate() {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(ME_KEY, student);
  render(
    <QueryClientProvider client={client}>
      <SessionGate>
        <EditProfilePage />
      </SessionGate>
    </QueryClientProvider>,
  );
  await screen.findByLabelText("Bio");
  return client;
}

test("a 401 on save refreshes the session once, then sends the same edit again", async () => {
  const updated: Me = { ...student, bio: "New bio" };
  const api = mockApi(fetchMock);
  api.next(token("old"), json(401, { detail: "Invalid token" }), token("new"), json(200, updated));
  const client = await renderEditInGate();

  type("Bio", "New bio");
  save();

  await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/profile"));
  expect(client.getQueryData(ME_KEY)).toEqual(updated);
  const calls = api.calls();
  expect(sent(calls)).toEqual([
    "POST /api/auth/refresh -",
    "PATCH /api/users/me Bearer old",
    "POST /api/auth/refresh -",
    "PATCH /api/users/me Bearer new",
  ]);
  expect(await calls[1].json()).toEqual({ bio: "New bio" });
  expect(await calls[3].json()).toEqual({ bio: "New bio" });
  expect(replace).not.toHaveBeenCalled();
});

test("a 401 on save that the refresh cannot fix goes to /login, without an error message", async () => {
  const api = mockApi(fetchMock);
  api.next(token("old"), json(401, { detail: "Invalid token" }), json(401, { detail: "No refresh token" }));
  await renderEditInGate();

  type("Bio", "New bio");
  save();

  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  // Leave the failed save the time to show an error, if it did.
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(push).not.toHaveBeenCalled();
  expect(api.calls()).toHaveLength(3);
});

test("a 401 on save whose refresh answers 503 keeps the form, and Save again works", async () => {
  const api = mockApi(fetchMock);
  api.next(token("old"), json(401, { detail: "Invalid token" }), json(503, { detail: "Sessions store unavailable" }));
  await renderEditInGate();

  type("Bio", "New bio");
  save();

  expect((await screen.findByRole("alert")).textContent).toContain("Horizon is busy right now.");
  expect(field("Bio").value).toBe("New bio");
  expect(replace).not.toHaveBeenCalled();

  api.next(json(401, { detail: "Invalid token" }), token("new"), json(200, { ...student, bio: "New bio" }));
  save();
  await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/profile"));
});
