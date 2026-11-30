import type { Mock } from "vitest";

type FetchMock = Mock<typeof fetch>;

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const isGoogleStatus = (request: Request) => request.method === "GET" && new URL(request.url).pathname.endsWith("/auth/google");

/**
 * Answers the API calls of a page in order, except the "is Google sign-in on?" check that the
 * sign-in and register pages make on load, which gets its own answer.
 */
export function mockApi(fetchMock: FetchMock, { google = false } = {}) {
  const queue: Response[] = [];
  fetchMock.mockImplementation(async (input) => {
    const request = input as Request;
    if (isGoogleStatus(request)) return json(200, { enabled: google });
    return queue.shift() ?? json(500, { detail: "no mocked answer" });
  });
  return {
    next: (...responses: Response[]) => queue.push(...responses),
    /** The requests the page made, without the Google status check. */
    calls: () => fetchMock.mock.calls.map((call) => call[0] as Request).filter((request) => !isGoogleStatus(request)),
  };
}
