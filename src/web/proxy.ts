import { sealData, unsealData } from "iron-session";
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "./lib/env";
import {
  isLiveSession,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  sessionCookieOptions,
  type SessionData,
} from "./lib/session/options";
import { refreshOnce, type Tokens } from "./lib/session/refresh";

/** Refresh when the access token has less than this left, so the page's own API calls don't hit 401. */
const REFRESH_AHEAD_MS = 60_000;
/** A hung API must not hang every navigation of every user whose token is about to expire. */
const REFRESH_TIMEOUT_MS = 5_000;

/**
 * Every other page needs a session (deny by default). Route handlers under /api/ are not redirected:
 * each must check the session itself and answer 401.
 */
const PUBLIC_PATHS = [
  /^\/$/,
  /^\/(login|register|verify-email|forgot-password|reset-password)$/,
  // A match's public page; /matches/new and a match's edit and manage pages need a session (F7).
  /^\/matches(\/(?!new$)[^/]+)?$/,
  /^\/venues(\/[^/]+)?$/,
  // A player's public profile (D-09); /players itself is not a page.
  /^\/players\/[^/]+$/,
  // The HUYỀN THOẠI SÂN CẦU game (D-30): static files with no account behind them. Its assets have a file extension, so the
  // matcher below already skips them; only the bare path arrives here.
  // /san-nha is its old address: next.config.ts redirects it, and it must not end at the login page either.
  /^\/(huyen-thoai-san-cau|san-nha)$/,
];

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.some((pattern) => pattern.test(pathname));
}

/** The API refused the refresh token (revoked, reused, expired): the session is over. */
class RefreshRejected extends Error {}

async function readSession(sealed: string, password: string): Promise<SessionData | null> {
  try {
    const data = await unsealData<Partial<SessionData>>(sealed, { password, ttl: SESSION_TTL_SECONDS });
    return isLiveSession(data) ? data : null;
  } catch {
    return null;
  }
}

async function callRefresh(apiBaseUrl: string, refreshToken: string, forwardedFor: string | null): Promise<Tokens> {
  const response = await fetch(`${apiBaseUrl}/api/v1/auth/refresh`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(forwardedFor ? { "x-forwarded-for": forwardedFor } : {}),
    },
    body: JSON.stringify({ refreshToken }),
    cache: "no-store",
    signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
  });
  if (response.ok) return (await response.json()) as Tokens;
  // 408/429 and 5xx are the API's trouble, not a dead session: keep the visitor signed in.
  const transient = response.status === 408 || response.status === 429 || response.status >= 500;
  throw transient ? new Error(`refresh failed with ${response.status}`) : new RefreshRejected();
}

/**
 * Keeps the session cookie fresh and guards private pages (ADR-021). Runs before every page and route handler.
 * Admin-only pages are guarded in the (admin) layout instead, from GET /me permissions.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { apiBaseUrl, sessionSecret, production } = serverEnv();
  const sealed = request.cookies.get(SESSION_COOKIE)?.value;
  let session = sealed ? await readSession(sealed, sessionSecret) : null;
  let newCookie: string | null = null;
  let clearCookie = Boolean(sealed) && !session;

  // Written as "not comfortably valid" so an unreadable accessExpiresAt (NaN) also refreshes.
  if (session && !(Date.parse(session.accessExpiresAt) - Date.now() >= REFRESH_AHEAD_MS)) {
    const forwardedFor = request.headers.get("x-forwarded-for");
    try {
      const tokens = await refreshOnce(session.refreshToken, (token) => callRefresh(apiBaseUrl, token, forwardedFor));
      session = { ...session, ...tokens };
      newCookie = await sealData(session, { password: sessionSecret, ttl: SESSION_TTL_SECONDS });
    } catch (error) {
      if (error instanceof RefreshRejected) {
        session = null;
        clearCookie = true;
      } else {
        // The API is unreachable or failing: keep the session and let the page show its own error.
        console.error("Session refresh failed; keeping the session", error);
      }
    }
  }

  const { pathname, search } = request.nextUrl;
  let response: NextResponse;
  if (!session && !isPublic(pathname) && !pathname.startsWith("/api/")) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", `${pathname}${search}`);
    response = NextResponse.redirect(login);
  } else if (newCookie || clearCookie) {
    // Server Components in this same request read cookies from the forwarded request, so rewrite it too.
    if (newCookie) request.cookies.set(SESSION_COOKIE, newCookie);
    else request.cookies.delete(SESSION_COOKIE);
    response = NextResponse.next({ request: { headers: request.headers } });
  } else {
    response = NextResponse.next();
  }

  if (newCookie) response.cookies.set(SESSION_COOKIE, newCookie, sessionCookieOptions(production));
  else if (clearCookie) response.cookies.delete(SESSION_COOKIE);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.[^/]+$).*)"],
};
