import { ApiError } from "@/lib/api/errors";
import type { SessionData } from "./options";

/** Where a page sends a visitor whose session the API has ended; the route checks again before clearing the cookie. */
export const SESSION_ENDED_PATH = "/api/session/ended";

/**
 * True when the API turned down an access token that should still be good: the account was suspended,
 * or its sessions were revoked (plan F10, "đăng xuất ở request kế tiếp"). proxy.ts refreshes a token a
 * minute before it expires, so an expired one here means the refresh failed for a transient reason; that
 * visitor stays signed in and sees the guest frame for this one page, as before.
 */
export function isRevokedSession(error: unknown, session: Partial<SessionData> | null, now = Date.now()): boolean {
  if (!(error instanceof ApiError) || error.status !== 401) return false;
  const expiresAt = Date.parse(session?.accessExpiresAt ?? "");
  return Number.isFinite(expiresAt) && expiresAt > now;
}
