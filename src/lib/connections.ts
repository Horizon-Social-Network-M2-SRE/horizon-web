// Calls to the connections routes (S2-04, S2-05) through the typed client.
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { getAccessToken } from "@/lib/auth";
import { withSession } from "@/lib/session";

export type Person = components["schemas"]["ConnectionItem"]["user"];
export type ConnectionsPage = components["schemas"]["ConnectionsPage"];
export type Direction = "received" | "sent";

/** The API answered, but not with what the page needs. `status` tells a refusal from an outage. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    what: string,
  ) {
    super(`${what} failed (${status})`);
  }
}

function auth() {
  const token = getAccessToken();
  return { headers: token ? { Authorization: `Bearer ${token}` } : {} };
}

/** The one detail that depends on the user type, narrowed on `userType`. */
export function detail(person: Person): string {
  switch (person.userType) {
    case "student":
      return person.major;
    case "staff":
      return person.adminRole;
    case "teacher":
      return person.speciality;
  }
}

export const fullName = (person: Pick<Person, "firstName" | "lastName">) => `${person.firstName} ${person.lastName}`;

/**
 * Ask `userId` to connect. "exists" is a 409: a link is already there, but it may be a request
 * waiting for the caller or a connection, so the caller reads the link again rather than assume.
 */
export async function sendRequest(userId: string): Promise<"sent" | "exists"> {
  const { response } = await withSession((headers) => api.POST("/connections", { body: { userId }, headers }));
  if (response.status === 409) return "exists";
  if (!response.ok) throw new ApiError(response.status, "POST /connections");
  return "sent";
}

/** One page of the caller's pending requests, `received` (to answer) or `sent`. */
export async function fetchRequests(direction: Direction, cursor: string | undefined) {
  const { data, response } = await api.GET("/connections/requests", {
    params: { query: { direction, cursor } },
    ...auth(),
  });
  if (!data) throw new ApiError(response.status, "GET /connections/requests");
  return data;
}

/** Received requests counted for the badge: one page of the most the API gives (50). */
export const PENDING_PAGE = 50;

/** How many requests wait for the caller's answer, and whether there are more than one page. */
export async function fetchPendingCount(): Promise<{ count: number; more: boolean }> {
  const { data, response } = await api.GET("/connections/requests", {
    params: { query: { direction: "received", limit: PENDING_PAGE } },
    ...auth(),
  });
  if (!data) throw new ApiError(response.status, "GET /connections/requests");
  return { count: data.items.length, more: data.nextCursor != null };
}

/** Accept or reject a request addressed to the caller. A 409 means it was already answered. */
export async function answerRequest(connectionId: string, accept: boolean) {
  const { response } = await api.POST(accept ? "/connections/{connection_id}/accept" : "/connections/{connection_id}/reject", {
    params: { path: { connection_id: connectionId } },
    ...auth(),
  });
  if (!response.ok && response.status !== 409) throw new ApiError(response.status, "answering a request");
}

/** One page of the caller's accepted connections, newest first (each with the other person). */
export async function fetchConnections(cursor: string | undefined) {
  const { data, response } = await api.GET("/connections", { params: { query: { cursor } }, ...auth() });
  if (!data) throw new ApiError(response.status, "GET /connections");
  return data;
}
