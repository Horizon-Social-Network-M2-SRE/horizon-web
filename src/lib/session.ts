// Requests made with the access token, and what to do when the API answers 401.
//
// The access token lives 15 minutes. When a request answers 401, the session is refreshed once
// from the refresh cookie (refreshSession) and the request is repeated once with the new token.
// If the refresh is refused (401), or the repeated request is still 401, the session is over: the
// token is forgotten and the visitor is sent to /login. If the refresh fails for another reason
// (503, no answer), the session is kept and the caller gets that failure, to show and try again.
// Never more than one refresh and one repeat per call.
import { clearSession, getAccessToken, RefreshError, refreshSession } from "./auth";

export type AuthHeaders = { Authorization?: string };

/** One refresh shared by every request that got a 401 at the same time. */
let refreshing: Promise<boolean> | null = null;

function refreshOnce(): Promise<boolean> {
  refreshing ??= refreshSession().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

// Where to go when the session is over. The signed-in layout (SessionGate) sets
// router.replace("/login"); signed-in pages are the only ones that call withSession.
let onSessionEnd: () => void = () => {};

/** Sets what happens when the session is over, after the token is forgotten. */
export function setSessionEndHandler(handler: () => void): void {
  onSessionEnd = handler;
}

function endSession(): void {
  clearSession();
  onSessionEnd();
}

function headersFor(token: string | null): AuthHeaders {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/**
 * Runs `call` with the session's Authorization header and handles a 401 (see the top of this file).
 * Only a 401 does that: any other answer, and a network error, are returned or thrown as they are.
 * After the session ended, the last answer (the 401) is returned while the page goes to /login.
 * When the refresh itself fails (not refused), its answer, e.g. a 503, or its network error takes
 * the place of the 401: the caller handles it like the same failure of its own request.
 *
 *   const { data, response } = await withSession((headers) => api.GET("/users/me", { headers }));
 */
export async function withSession<T extends { response: Response }>(
  call: (headers: AuthHeaders) => Promise<T>,
): Promise<T> {
  const used = getAccessToken();
  const first = await call(headersFor(used));
  if (first.response.status !== 401) return first;

  // Another request already refreshed while this one was on its way: repeat it with that token.
  const current = getAccessToken();
  if (current === null || current === used) {
    try {
      if (!(await refreshOnce())) {
        endSession();
        return first;
      }
    } catch (error) {
      if (error instanceof RefreshError) return { ...first, response: error.response };
      throw error;
    }
  }

  const second = await call(headersFor(getAccessToken()));
  if (second.response.status === 401) endSession();
  return second;
}
