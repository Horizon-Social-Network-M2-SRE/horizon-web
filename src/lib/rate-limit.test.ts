import { expect, test } from "vitest";
import { json, tooMany } from "@/test/api-mock";
import { FALLBACK_WAIT, rateLimitWait, retryAfterSeconds } from "./rate-limit";

test("Retry-After is read as seconds or as an HTTP date", () => {
  const now = Date.parse("2026-12-25T10:00:00Z");
  expect(retryAfterSeconds("30", now)).toBe(30);
  expect(retryAfterSeconds("1.2", now)).toBe(2);
  expect(retryAfterSeconds("0", now)).toBe(0);
  expect(retryAfterSeconds("Fri, 25 Dec 2026 10:00:45 GMT", now)).toBe(45);
  expect(retryAfterSeconds("Fri, 25 Dec 2026 09:00:00 GMT", now)).toBe(0);
  for (const unreadable of [null, "", " ", "soon", "-5", "Infinity"]) {
    expect(retryAfterSeconds(unreadable, now)).toBeUndefined();
  }
});

test.each([
  ["the API's seconds", "42", 42],
  ["zero: one second, so the button is not pressed in the same instant", "0", 1],
  ["a date in the past", "Fri, 25 Dec 2020 10:00:00 GMT", 1],
  ["nothing", undefined, FALLBACK_WAIT],
  ["something unreadable", "soon", FALLBACK_WAIT],
  ["a wait of days (a wrong clock)", "Fri, 25 Dec 2099 10:00:00 GMT", FALLBACK_WAIT],
])("a 429 with %s", (_, header, seconds) => {
  expect(rateLimitWait(tooMany(header))).toBe(seconds);
});

test("only a 429 asks to wait", () => {
  const busy = json(503, { detail: "Try later" });
  busy.headers.set("Retry-After", "5");
  expect(rateLimitWait(busy)).toBeUndefined();
});
