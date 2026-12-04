import { redirect } from "next/navigation";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ApiError } from "../api/errors";
import { toActionError } from "./result";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

test("an ApiError becomes a failed result with Vietnamese copy for its code", () => {
  const result = toActionError(new ApiError(409, "match_full", "Match is full.", "req-1"));
  expect(result).toEqual({ ok: false, code: "match_full", message: "Kèo đã đủ người." });
});

// The request id is how support finds the API log line; the user never sees it.
// A wrong password is not an incident: 4xx logs as a warning, 5xx as an error.
test("the API's request id is logged, at warn for 4xx and error for 5xx", () => {
  toActionError(new ApiError(409, "match_full", "Match is full.", "req-1"));
  expect(console.warn).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ code: "match_full", requestId: "req-1", status: 409 }));
  expect(console.error).not.toHaveBeenCalled();
  toActionError(new ApiError(503, "internal_error", "Down.", "req-9"));
  expect(console.error).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ requestId: "req-9", status: 503 }));
});

// A thrown fetch (API down, DNS, timeout) must not be reported as success or leak internals.
test("anything else becomes network_error", () => {
  expect(toActionError(new TypeError("fetch failed"))).toEqual({
    ok: false,
    code: "network_error",
    message: "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.",
  });
});

// An action that redirects after success must not report "cannot reach the server".
test("redirect() inside the action is re-thrown, not turned into an error result", () => {
  let thrown: unknown;
  try {
    redirect("/activity");
  } catch (error) {
    thrown = error;
  }
  expect(() => toActionError(thrown)).toThrow();
});
