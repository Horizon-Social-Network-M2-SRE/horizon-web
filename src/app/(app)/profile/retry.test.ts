import { describe, expect, test } from "vitest";
import { ProfileError, retryable } from "./retry";

describe("retryable", () => {
  test.each([
    ["a plain Error", new Error("no answer")],
    ["a TypeError", new TypeError("Failed to fetch")],
  ])("retries no answer (%s) on the first and second failure", (_, error) => {
    expect(retryable(0, error)).toBe(true);
    expect(retryable(1, error)).toBe(true);
  });

  test.each([502, 503, 504])("retries a %i on the first and second failure", (status) => {
    expect(retryable(0, new ProfileError(status))).toBe(true);
    expect(retryable(1, new ProfileError(status))).toBe(true);
  });

  test.each([501, 401, 500, 429])("never retries a %i", (status) => {
    expect(retryable(0, new ProfileError(status))).toBe(false);
    expect(retryable(1, new ProfileError(status))).toBe(false);
  });

  test.each([
    ["no answer", new TypeError("Failed to fetch")],
    ["a 503", new ProfileError(503)],
    ["a 501", new ProfileError(501)],
  ])("stops at the third failure, also for %s", (_, error) => {
    expect(retryable(2, error)).toBe(false);
  });
});
