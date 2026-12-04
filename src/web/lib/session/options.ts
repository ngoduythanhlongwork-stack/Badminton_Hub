import type { SessionOptions } from "iron-session";
import { serverEnv } from "../env";

/** Tokens live only in this encrypted httpOnly cookie; JavaScript in the page cannot read them (ADR-021). */
export type SessionData = {
  accessToken: string;
  accessExpiresAt: string;
  refreshToken: string;
  refreshExpiresAt: string;
  accountId: string;
};

export const SESSION_COOKIE = "bh_session";
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

/** Cookie attributes shared by iron-session and proxy.ts, which writes the cookie itself. */
export function sessionCookieOptions(production: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: production,
    path: "/",
    // iron-session's own rule: expire the cookie a minute before the seal does.
    maxAge: SESSION_TTL_SECONDS - 60,
  };
}

export function sessionOptions(): SessionOptions {
  const env = serverEnv();
  return {
    cookieName: SESSION_COOKIE,
    password: env.sessionSecret,
    ttl: SESSION_TTL_SECONDS,
    cookieOptions: sessionCookieOptions(env.production),
  };
}

/** True when the session holds tokens and the refresh token has not expired. */
export function isLiveSession(data: Partial<SessionData> | null | undefined, now = Date.now()): data is SessionData {
  return Boolean(
    data?.accessToken && data.refreshToken && data.refreshExpiresAt && Date.parse(data.refreshExpiresAt) > now,
  );
}
