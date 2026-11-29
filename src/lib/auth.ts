// Sign-in session for the browser.
//
// The access token (JWT, 15 min) is kept in memory only: never in localStorage, sessionStorage
// or a cookie written by JS, so a script injected into the page cannot read it back later.
// The refresh token is an httpOnly cookie (path /api/auth) that only the browser sends.
import type { Client } from "openapi-fetch";
import { api } from "./api/client";
import type { components } from "./api/schema";

// The auth part of the backend contract, written by hand until horizon-backend publishes
// openapi.json and `npm run api:generate` replaces the placeholder schema (then drop this
// type and use `api` directly).
type AuthPaths = {
  "/auth/login": {
    post: {
      requestBody: {
        content: {
          // OAuth2 password form: `username` is the email.
          "application/x-www-form-urlencoded": { username: string; password: string };
        };
      };
      responses: {
        200: {
          content: {
            "application/json": { access_token: string; token_type: string; expires_in: number };
          };
        };
        401: { content: { "application/json": { detail: string } } };
        422: { content: { "application/json": { detail: unknown } } };
      };
    };
  };
  "/auth/logout": {
    post: {
      responses: { 204: { content?: never } };
    };
  };
};

// Same client (baseUrl /api, credentials "include"), typed with the auth routes above.
const authApi = api as unknown as Client<AuthPaths>;

let accessToken: string | null = null;

/** The current access token, or null when signed out (or after a page reload). */
export function getAccessToken(): string | null {
  return accessToken;
}

/** A failed sign-in. `status` is 401 for a wrong email or password, 422 for a malformed body. */
export class LoginError extends Error {
  constructor(readonly status: number) {
    super(status === 401 ? "Incorrect email or password" : `Sign-in failed (${status})`);
    this.name = "LoginError";
  }
}

/** Signs in and keeps the access token in memory. The server sets the refresh cookie. */
export async function login(email: string, password: string): Promise<void> {
  const { data, response } = await authApi.POST("/auth/login", {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: { username: email.trim(), password },
  });
  if (!data) {
    throw new LoginError(response.status);
  }
  accessToken = data.access_token;
}

/**
 * Ends the session on the server (refresh cookie cleared, access token refused) and forgets
 * the token here. The local token is dropped even if the request fails.
 */
export async function logout(): Promise<void> {
  const token = accessToken;
  accessToken = null;
  await authApi.POST("/auth/logout", {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

/** The register body: the profile of the chosen user type plus the password (generated from the contract). */
export type RegisterInput =
  | components["schemas"]["StudentRegister"]
  | components["schemas"]["StaffRegister"]
  | components["schemas"]["TeacherRegister"];

/**
 * A failed registration. `status` is 409 when the email is already registered, 422 when a field is
 * refused by the server (`detail` is then its first message, e.g. a reserved email domain).
 */
export class RegisterError extends Error {
  constructor(
    readonly status: number,
    readonly detail?: string,
  ) {
    super(detail ?? `Registration failed (${status})`);
    this.name = "RegisterError";
  }
}

// FastAPI answers {"detail": "..."} for its own errors and {"detail": [{"msg": ...}]} for a 422.
function firstDetail(error: unknown): string | undefined {
  const detail = (error as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && typeof detail[0]?.msg === "string") return detail[0].msg;
  return undefined;
}

/**
 * Creates the account, then signs in with the same credentials: register itself does not sign in.
 * Throws RegisterError if the account is not created, LoginError if only the sign-in fails.
 */
export async function register(input: RegisterInput): Promise<void> {
  const { error, response } = await api.POST("/auth/register", { body: input });
  if (error !== undefined || !response.ok) {
    throw new RegisterError(response.status, firstDetail(error));
  }
  await login(input.email, input.password);
}
