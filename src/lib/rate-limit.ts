// A 429 from the API: how long to wait before trying again. The API counts requests per 60 s window
// (sign-in and register together per IP address, posts per user) and answers with a Retry-After header.
// The header is readable because the browser calls the API on its own origin (/api). An API on another
// origin would have to list it in Access-Control-Expose-Headers, or the wait falls back to a full window.

/** The API's window: when the wait is missing or makes no sense, waiting this long is always enough. */
export const FALLBACK_WAIT = 60;

/** A longer wait is not one of this API's (a wrong clock on one side, with a date): not believed. */
const LONGEST_WAIT = 3600;

/** Retry-After in seconds: a number of seconds, or an HTTP date. Undefined when missing or unreadable. */
export function retryAfterSeconds(header: string | null, now = Date.now()): number | undefined {
  const value = header?.trim() ?? "";
  if (/^\d+(\.\d+)?$/.test(value)) return Math.ceil(Number(value));
  // An HTTP date starts with the day's name. Date.parse alone would also take "-5" for a year.
  const at = /^[a-z]{3}/i.test(value) ? Date.parse(value) : NaN;
  return Number.isNaN(at) ? undefined : Math.max(0, Math.ceil((at - now) / 1000));
}

/** Seconds to wait after a 429, always 1 or more. Undefined for any other answer. */
export function rateLimitWait(response: Response): number | undefined {
  if (response.status !== 429) return undefined;
  const seconds = retryAfterSeconds(response.headers.get("Retry-After"));
  if (seconds === undefined || seconds > LONGEST_WAIT) return FALLBACK_WAIT;
  return Math.max(1, seconds);
}
