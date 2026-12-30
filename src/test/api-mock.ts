import type { Mock } from "vitest";

type FetchMock = Mock<typeof fetch>;

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** The API's 429 (app/core/ratelimit.py), with `Retry-After` when given. */
export function tooMany(retryAfter?: string): Response {
  const response = json(429, { detail: "Too many requests, try again later" });
  if (retryAfter !== undefined) response.headers.set("Retry-After", retryAfter);
  return response;
}

const isGoogleStatus = (request: Request) => request.method === "GET" && new URL(request.url).pathname.endsWith("/auth/google");

const isSuggestions = (request: Request) => new URL(request.url).pathname.endsWith("/users/suggestions");

/**
 * Answers the API calls of a page in order, except two reads that pages make on load, which get their
 * own answers: the "is Google sign-in on?" check of the sign-in and register pages, and the suggested
 * people of the Find people card. Each read of the suggestions takes the next of `suggestions`, and the
 * last one is repeated (functions, as a Response is read once); without any, there is no one to suggest.
 */
export function mockApi(fetchMock: FetchMock, { google = false, suggestions = [] as (() => Response)[] } = {}) {
  const queue: Response[] = [];
  let reads = 0;
  fetchMock.mockImplementation(async (input) => {
    const request = input as Request;
    if (isGoogleStatus(request)) return json(200, { enabled: google });
    if (isSuggestions(request)) {
      const answer = suggestions[Math.min(reads++, suggestions.length - 1)];
      return answer ? answer() : json(200, { items: [] });
    }
    return queue.shift() ?? json(500, { detail: "no mocked answer" });
  });
  const requests = () => fetchMock.mock.calls.map((call) => call[0] as Request);
  return {
    next: (...responses: Response[]) => queue.push(...responses),
    /** The requests the page made, without the two reads above. */
    calls: () => requests().filter((request) => !isGoogleStatus(request) && !isSuggestions(request)),
    suggestionCalls: () => requests().filter(isSuggestions),
  };
}
