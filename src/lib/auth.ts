// Sign-in session for the browser.
//
// The access token (JWT, 15 min) is kept in memory only: never in localStorage, sessionStorage
// or a cookie written by JS, so a script injected into the page cannot read it back later.
// The refresh token is an httpOnly cookie (path /api/auth) that only the browser sends.
import { api, baseUrl } from "./api/client";
import type { components } from "./api/schema";
import { rateLimitWait } from "./rate-limit";

let accessToken: string | null = null;
const listeners = new Set<() => void>();

/** Every change of the token goes through here, so `subscribeSession` hears signing in and out. */
function setAccessToken(token: string | null): void {
  if (token === accessToken) return;
  accessToken = token;
  for (const listener of listeners) listener();
}

/** The current access token, or null when signed out (or after a page reload). */
export function getAccessToken(): string | null {
  return accessToken;
}

/**
 * Calls `listener` when the session starts or ends (the token is set or forgotten). For
 * `useSyncExternalStore`: parts of the page outside the signed-in gate, like the navigation, start
 * their requests once there is a token. Returns the unsubscribe function.
 */
export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Forgets the access token here only (no request): the API refused it, or the session ended. */
export function clearSession(): void {
  setAccessToken(null);
}

/**
 * A failed sign-in. `status` is 401 for a wrong email or password, 422 for a malformed body, 429 for
 * too many attempts from this IP address (`retryAfter` is then the seconds to wait).
 */
export class LoginError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfter?: number,
  ) {
    super(status === 401 ? "Incorrect email or password" : `Sign-in failed (${status})`);
    this.name = "LoginError";
  }
}

type LoginForm = components["schemas"]["Body_login_auth_login_post"];

/** Signs in and keeps the access token in memory. The server sets the refresh cookie. */
export async function login(email: string, password: string): Promise<void> {
  // OAuth2 password form: `username` is the email. The generated type requires `scope` because it
  // has a default in the contract, but the API does not need it: it is left out, hence the cast.
  const form: Omit<LoginForm, "scope"> = { username: email.trim(), password };
  const { data, response } = await api.POST("/auth/login", {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form as LoginForm,
  });
  if (!data) {
    throw new LoginError(response.status, rateLimitWait(response));
  }
  setAccessToken(data.access_token);
}

/**
 * Ends the session on the server (refresh cookie cleared, access token refused) and forgets
 * the token here. The local token is dropped even if the request fails.
 */
export async function logout(): Promise<void> {
  const token = accessToken;
  setAccessToken(null);
  await api.POST("/auth/logout", {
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
 * refused by the server (`detail` is then its first message, e.g. a reserved email domain), 429 for
 * too many attempts from this IP address, sign-ins included (`retryAfter`: the seconds to wait).
 */
export class RegisterError extends Error {
  constructor(
    readonly status: number,
    readonly detail?: string,
    readonly retryAfter?: number,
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
    throw new RegisterError(response.status, firstDetail(error), rateLimitWait(response));
  }
  await login(input.email, input.password);
}

/** The refresh got an answer, but neither a token nor a refusal (503: the session store is down). */
export class RefreshError extends Error {
  constructor(readonly response: Response) {
    super(`Session refresh failed (${response.status})`);
    this.name = "RefreshError";
  }
}

/**
 * Trades the refresh cookie for a new access token. Returns false only when the API refuses it
 * (401): there is no session any more. An outage says nothing about the session, so the token is
 * kept as it is and the error is thrown: RefreshError, or fetch's own error when there is no answer.
 */
export async function refreshSession(): Promise<boolean> {
  const { data, response } = await api.POST("/auth/refresh");
  if (!data && response.status !== 401) throw new RefreshError(response);
  setAccessToken(data?.access_token ?? null);
  return accessToken !== null;
}

/**
 * Gets an access token if there is none: after a page reload, or after the redirect back from
 * Google (which signs in with the cookie only). Same result and errors as refreshSession.
 */
export async function restoreSession(): Promise<boolean> {
  return accessToken ? true : refreshSession();
}

/** Whether the API has a Google client configured (the button is shown only then). */
export async function googleEnabled(): Promise<boolean> {
  const { data } = await api.GET("/auth/google");
  return data?.enabled === true;
}

/** Full-page navigation target of "Continue with Google": the API sends the browser to Google. */
export const googleStartUrl = `${baseUrl}/auth/google/start`;

/** Why the API sent the browser back from Google to /login (?error=google_...). */
export const GOOGLE_ERRORS: Record<string, string> = {
  google_domain: "Use your Horizon Google account (@horizon-tech.tn or @horizon-university.tn).",
  google_cancelled: "Google sign-in was cancelled.",
  google_failed: "Google sign-in did not work. Please try again.",
  google_unavailable: "Google sign-in is not available right now. Use your email and password.",
};

export type GooglePending = components["schemas"]["GoogleSignupPending"];

export type GoogleSignupInput =
  | components["schemas"]["StudentGoogleSignup"]
  | components["schemas"]["StaffGoogleSignup"]
  | components["schemas"]["TeacherGoogleSignup"];

/** The person Google just signed in, waiting for their role; null when the step expired. */
export async function getGoogleSignup(): Promise<GooglePending | null> {
  const { data } = await api.GET("/auth/google/signup");
  return data ?? null;
}

/** Creates the account from the Google identity plus the role, and signs in. */
export async function completeGoogleSignup(input: GoogleSignupInput): Promise<void> {
  const { data, error, response } = await api.POST("/auth/google/signup", { body: input });
  if (!data) {
    throw new RegisterError(response.status, firstDetail(error));
  }
  setAccessToken(data.access_token);
}
