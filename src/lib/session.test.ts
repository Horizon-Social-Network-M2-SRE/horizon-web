import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { json } from "@/test/api-mock";
import { clearSession, getAccessToken, login } from "./auth";
import { setSessionEndHandler, withSession } from "./session";

// The API client keeps a reference to fetch when it is created: the mock must exist first.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  globalThis.fetch = mock;
  return mock;
});

const student: components["schemas"]["StudentMe"] = {
  id: "u1",
  firstName: "Sara",
  lastName: "Demo",
  email: "sara.demo@horizon.example",
  userType: "student",
  major: "Computer Science",
};

const onSessionEnd = vi.fn();

/**
 * A small fake API. GET /users/me accepts only `Bearer new` (unless `me` says otherwise);
 * POST /auth/refresh answers with `refresh()`. Every request is recorded.
 */
function server({
  refresh = () => json(200, { access_token: "new", token_type: "bearer", expires_in: 900 }),
  me = (request: Request) =>
    request.headers.get("Authorization") === "Bearer new" ? json(200, student) : json(401, { detail: "Invalid token" }),
}: { refresh?: () => Response | Promise<Response>; me?: (request: Request) => Response } = {}) {
  fetchMock.mockImplementation(async (input) => {
    const request = input as Request;
    const path = new URL(request.url).pathname;
    if (path === "/api/auth/refresh") return refresh();
    if (path === "/api/users/me") return me(request);
    return json(500, { detail: `not mocked: ${path}` });
  });
  const calls = (path: string) =>
    fetchMock.mock.calls.map((call) => call[0] as Request).filter((r) => new URL(r.url).pathname === `/api${path}`);
  return { calls };
}

const getMe = () => withSession((headers) => api.GET("/users/me", { headers }));

// Signed in with a token the API no longer accepts (expired).
beforeEach(async () => {
  fetchMock.mockReset();
  onSessionEnd.mockReset();
  clearSession();
  fetchMock.mockResolvedValueOnce(json(200, { access_token: "old", token_type: "bearer", expires_in: 900 }));
  await login("sara.demo@horizon.example", "Demo-pass-123");
  fetchMock.mockReset();
  setSessionEndHandler(onSessionEnd);
});
afterEach(() => {
  setSessionEndHandler(() => {});
});

test("401, refresh OK, 200: returns the data and repeats the request once with the new token", async () => {
  const api = server();

  const { data } = await getMe();

  expect(data).toEqual(student);
  const me = api.calls("/users/me");
  expect(me.map((r) => r.headers.get("Authorization"))).toEqual(["Bearer old", "Bearer new"]);
  expect(api.calls("/auth/refresh")).toHaveLength(1);
  expect(getAccessToken()).toBe("new");
  expect(onSessionEnd).not.toHaveBeenCalled();
});

test("401, refresh refused (401): ends the session (token cleared, redirect) and does not repeat the request", async () => {
  const api = server({ refresh: () => json(401, { detail: "No refresh token" }) });

  const { data, response } = await getMe();

  expect(data).toBeUndefined();
  expect(response.status).toBe(401);
  expect(api.calls("/users/me")).toHaveLength(1);
  expect(api.calls("/auth/refresh")).toHaveLength(1);
  expect(getAccessToken()).toBeNull();
  expect(onSessionEnd).toHaveBeenCalledOnce();
});

test("refresh OK but the repeated request is still 401: ends the session, no loop", async () => {
  const api = server({ me: () => json(401, { detail: "Invalid token" }) });

  const { response } = await getMe();

  expect(response.status).toBe(401);
  expect(api.calls("/users/me")).toHaveLength(2);
  expect(api.calls("/auth/refresh")).toHaveLength(1);
  expect(getAccessToken()).toBeNull();
  expect(onSessionEnd).toHaveBeenCalledOnce();
});

test.each([502, 503, 504])("401, refresh answers %i: keeps the session, and the caller gets that answer", async (status) => {
  let down = true;
  const api = server({
    refresh: () =>
      down
        ? json(status, { detail: "Unavailable" })
        : json(200, { access_token: "new", token_type: "bearer", expires_in: 900 }),
  });

  const { data, response } = await getMe();

  expect(data).toBeUndefined();
  expect(response.status).toBe(status);
  expect(api.calls("/users/me")).toHaveLength(1);
  expect(getAccessToken()).toBe("old");
  expect(onSessionEnd).not.toHaveBeenCalled();

  // Once the API is back, the same call works: the session was not lost.
  down = false;
  expect((await getMe()).data).toEqual(student);
});

test("401, refresh gets no answer (network): keeps the session and throws that error", async () => {
  const api = server({ refresh: () => Promise.reject(new TypeError("Failed to fetch")) });

  await expect(getMe()).rejects.toThrow("Failed to fetch");
  expect(api.calls("/users/me")).toHaveLength(1);
  expect(getAccessToken()).toBe("old");
  expect(onSessionEnd).not.toHaveBeenCalled();
});

test("two requests failing at the same time share one refresh", async () => {
  let answerRefresh!: (response: Response) => void;
  const api = server({ refresh: () => new Promise<Response>((resolve) => (answerRefresh = resolve)) });

  const both = Promise.all([getMe(), getMe()]);
  await vi.waitFor(() => expect(api.calls("/auth/refresh")).toHaveLength(1));
  answerRefresh(json(200, { access_token: "new", token_type: "bearer", expires_in: 900 }));
  const [a, b] = await both;

  expect(a.data).toEqual(student);
  expect(b.data).toEqual(student);
  expect(api.calls("/auth/refresh")).toHaveLength(1);
  expect(api.calls("/users/me")).toHaveLength(4);
  expect(onSessionEnd).not.toHaveBeenCalled();
});

test("a 401 that arrives after another request refreshed uses the new token, without a second refresh", async () => {
  // Request A is sent with the old token and its answer (401) is held back.
  let answerA!: () => void;
  let held = false;
  const api = server();
  const plain = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (input, init) => {
    const request = input as Request;
    if (!held && new URL(request.url).pathname === "/api/users/me") {
      held = true;
      await new Promise<void>((resolve) => (answerA = resolve));
    }
    return plain(input, init);
  });

  const a = getMe();
  await vi.waitFor(() => expect(held).toBe(true));
  // Request B also gets a 401, refreshes, and repeats: the token is now "new".
  expect((await getMe()).data).toEqual(student);
  answerA();

  expect((await a).data).toEqual(student);
  expect(api.calls("/auth/refresh")).toHaveLength(1);
  expect(onSessionEnd).not.toHaveBeenCalled();
});

test.each([422, 503, 500])("a %i is returned as it is: no refresh, no redirect", async (status) => {
  const api = server({ me: () => json(status, { detail: "refused" }) });

  const { response } = await getMe();

  expect(response.status).toBe(status);
  expect(api.calls("/users/me")).toHaveLength(1);
  expect(api.calls("/auth/refresh")).toHaveLength(0);
  expect(getAccessToken()).toBe("old");
  expect(onSessionEnd).not.toHaveBeenCalled();
});

test("a network error is thrown as it is: no refresh, no redirect", async () => {
  const api = server({
    me: () => {
      throw new TypeError("Failed to fetch");
    },
  });

  await expect(getMe()).rejects.toThrow("Failed to fetch");
  expect(api.calls("/auth/refresh")).toHaveLength(0);
  expect(onSessionEnd).not.toHaveBeenCalled();
});
