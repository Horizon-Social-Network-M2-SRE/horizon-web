/** The API answered, but not with the profile. */
export class ProfileError extends Error {
  constructor(readonly status: number) {
    super(`GET /users/me failed (${status})`);
  }
}

// Retry by itself only what may pass a moment later (no answer, or a gateway/server hiccup), twice at most.
// A 401 or a 501 will not change on its own: show the error and its "Try again" at once.
// A 429 is not in the list: sent again before its Retry-After, it would only be refused again.
export const retryable = (failures: number, error: Error) =>
  failures < 2 && (!(error instanceof ProfileError) || [502, 503, 504].includes(error.status));
