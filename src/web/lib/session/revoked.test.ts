import { expect, test } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { isRevokedSession } from "./revoked";

const NOW = Date.parse("2026-12-08T10:00:00Z");
const live = { accessExpiresAt: "2026-12-08T10:10:00Z" };

// A suspended account's token is turned down while it still has minutes left: that, and only that, signs the player out.
test("a 401 on a token that has not expired is a revoked session", () => {
  expect(isRevokedSession(new ApiError(401, "invalid_access_token", "no"), live, NOW)).toBe(true);
});

// proxy.ts keeps a session whose refresh failed for a transient reason; a 401 then must not sign the player out.
test("a 401 on an expired token is not a revoked session", () => {
  expect(isRevokedSession(new ApiError(401, "invalid_access_token", "no"), { accessExpiresAt: "2026-12-08T09:59:00Z" }, NOW)).toBe(false);
});

test("other errors and unreadable sessions are not a revoked session", () => {
  expect(isRevokedSession(new ApiError(403, "forbidden", "no"), live, NOW)).toBe(false);
  expect(isRevokedSession(new ApiError(503, "internal_error", "no"), live, NOW)).toBe(false);
  expect(isRevokedSession(new Error("network"), live, NOW)).toBe(false);
  expect(isRevokedSession(new ApiError(401, "invalid_access_token", "no"), { accessExpiresAt: "not a date" }, NOW)).toBe(false);
  expect(isRevokedSession(new ApiError(401, "invalid_access_token", "no"), null, NOW)).toBe(false);
});
