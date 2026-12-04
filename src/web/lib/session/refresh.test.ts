import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { refreshOnce, resetRefreshCache, type Tokens } from "./refresh";

function tokens(prefix: string): Tokens {
  return {
    accessToken: `${prefix}-access`,
    accessExpiresAt: "2026-12-05T12:15:00Z",
    refreshToken: `${prefix}-refresh`,
    refreshExpiresAt: "2027-01-04T12:00:00Z",
  };
}

beforeEach(() => resetRefreshCache());
afterEach(() => vi.useRealTimers());

// The API revokes the whole session family when a refresh token is reused, so two tabs or
// several Server Components refreshing at once must share one call or the user is logged out.
test("concurrent refreshes with the same token call the API once", async () => {
  const call = vi.fn(async () => tokens("new"));
  const results = await Promise.all(Array.from({ length: 5 }, () => refreshOnce("old", call)));
  expect(call).toHaveBeenCalledTimes(1);
  expect(new Set(results.map((r) => r.refreshToken))).toEqual(new Set(["new-refresh"]));
});

test("a late request with the rotated token reuses the result for 30 seconds", async () => {
  vi.useFakeTimers();
  const call = vi.fn(async () => tokens("new"));
  await refreshOnce("old", call);
  vi.advanceTimersByTime(29_000);
  await refreshOnce("old", call);
  expect(call).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(2_000);
  await refreshOnce("old", call);
  expect(call).toHaveBeenCalledTimes(2);
});

test("a failed refresh is not cached", async () => {
  const call = vi.fn().mockRejectedValueOnce(new Error("revoked")).mockResolvedValueOnce(tokens("new"));
  await expect(refreshOnce("old", call)).rejects.toThrow("revoked");
  await expect(refreshOnce("old", call)).resolves.toBeDefined();
});

test("different refresh tokens do not share a result", async () => {
  const call = vi.fn(async (token: string) => tokens(token));
  const [a, b] = await Promise.all([refreshOnce("a", call), refreshOnce("b", call)]);
  expect(call).toHaveBeenCalledTimes(2);
  expect([a.refreshToken, b.refreshToken]).toEqual(["a-refresh", "b-refresh"]);
});
