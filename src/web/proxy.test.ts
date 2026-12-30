import { sealData, unsealData } from "iron-session";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { resetRefreshCache } from "./lib/session/refresh";
import { SESSION_COOKIE, type SessionData } from "./lib/session/options";
import { proxy } from "./proxy";

const SECRET = "proxy-test-secret-0123456789abcdef-0123";

function session(overrides: Partial<SessionData> = {}): SessionData {
  return {
    accessToken: "old-access",
    accessExpiresAt: new Date(Date.now() + 30_000).toISOString(),
    refreshToken: "old-refresh",
    refreshExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    accountId: "acc-1",
    ...overrides,
  };
}

async function request(path: string, data?: SessionData) {
  const headers = new Headers({ "x-forwarded-for": "203.0.113.7" });
  if (data) headers.set("cookie", `${SESSION_COOKIE}=${await sealData(data, { password: SECRET })}; theme=x`);
  return new NextRequest(new URL(path, "http://web.test"), { headers });
}

function refreshResponse() {
  return new Response(
    JSON.stringify({
      accessToken: "new-access",
      accessExpiresAt: new Date(Date.now() + 900_000).toISOString(),
      refreshToken: "new-refresh",
      refreshExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

/** The cookie header Next will hand to Server Components in this same request. */
function forwardedCookie(response: Response) {
  return response.headers.get("x-middleware-request-cookie");
}

beforeEach(() => {
  resetRefreshCache();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.stubEnv("API_BASE_URL", "http://api.test");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("a session about to expire is refreshed: new cookie on the response and on the forwarded request", async () => {
  const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => refreshResponse());
  vi.stubGlobal("fetch", fetch);

  const response = await proxy(await request("/activity", session()));

  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, init] = fetch.mock.calls[0];
  expect(url).toBe("http://api.test/api/v1/auth/refresh");
  expect(JSON.parse(String(init?.body))).toEqual({ refreshToken: "old-refresh" });
  expect(new Headers(init?.headers).get("x-forwarded-for")).toBe("203.0.113.7");

  const setCookie = response.headers.get("set-cookie") ?? "";
  expect(setCookie).toMatch(new RegExp(`^${SESSION_COOKIE}=`));
  expect(setCookie).toMatch(/HttpOnly/i);
  expect(setCookie).toMatch(/SameSite=lax/i);

  const sealed = setCookie.split(";")[0].slice(SESSION_COOKIE.length + 1);
  const stored = await unsealData<SessionData>(sealed, { password: SECRET });
  expect(stored).toMatchObject({ accessToken: "new-access", refreshToken: "new-refresh", accountId: "acc-1" });

  const forwarded = forwardedCookie(response) ?? response.headers.get("x-middleware-override-headers") ?? "";
  expect(forwarded).toContain(SESSION_COOKIE);
  expect(response.headers.get("x-middleware-request-cookie")).toContain(sealed);
});

test("a fresh session is not refreshed", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const response = await proxy(await request("/activity", session({ accessExpiresAt: new Date(Date.now() + 600_000).toISOString() })));
  expect(fetch).not.toHaveBeenCalled();
  expect(response.headers.get("location")).toBeNull();
  expect(response.headers.get("set-cookie")).toBeNull();
});

test("no session on a protected route redirects to login with the path to come back to", async () => {
  const response = await proxy(await request("/activity"));
  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe("http://web.test/login?next=%2Factivity");
});

// Onboarding, profile and settings belong to the signed-in player; only /players/{id} is public (D-09).
test.each(["/onboarding", "/profile", "/profile/edit", "/settings", "/players"])("no session on %s redirects to login", async (path) => {
  const response = await proxy(await request(path));
  expect(response.headers.get("location")).toBe(`http://web.test/login?next=${encodeURIComponent(path)}`);
});

// The Host's screens (F7): drawing up, editing and managing a match need an account.
test.each(["/matches/new", "/matches/0b8f6c1e-0000-4000-8000-000000000001/manage", "/matches/0b8f6c1e-0000-4000-8000-000000000001/edit", "/profile/organizer"])(
  "no session on the Host's page %s redirects to login",
  async (path) => {
    const response = await proxy(await request(path));
    expect(response.headers.get("location")).toBe(`http://web.test/login?next=${encodeURIComponent(path)}`);
  },
);

// Only the game's own address and its old one are open (D-30, D-32). A neighbouring path must not ride along on a loose pattern.
test.each(["/huyen-thoai-san-cau-admin", "/huyen-thoai-san-cau/settings", "/san-nha-admin", "/san-nha/settings"])("no session on %s, next to the game, redirects to login", async (path) => {
  const response = await proxy(await request(path));
  expect(response.headers.get("location")).toBe(`http://web.test/login?next=${encodeURIComponent(path)}`);
});

test("the redirect keeps the query string in next", async () => {
  const response = await proxy(await request("/activity?view=history"));
  expect(response.headers.get("location")).toBe("http://web.test/login?next=%2Factivity%3Fview%3Dhistory");
});

test.each(["/", "/matches", "/matches/0b8f6c1e-0000-4000-8000-000000000001", "/venues", "/venues/v1", "/players/0b8f6c1e-0000-4000-8000-000000000002", "/login", "/register", "/verify-email", "/forgot-password", "/reset-password", "/huyen-thoai-san-cau", "/san-nha"])(
  "no session on public route %s goes through",
  async (path) => {
    const response = await proxy(await request(path));
    expect(response.headers.get("location")).toBeNull();
  },
);

test("a rejected refresh clears the cookie and sends a protected route to login", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { code: "invalid_or_expired_token", message: "x" } }), { status: 401 })));
  const response = await proxy(await request("/activity", session()));
  expect(response.headers.get("location")).toBe("http://web.test/login?next=%2Factivity");
  expect(response.headers.get("set-cookie")).toMatch(new RegExp(`^${SESSION_COOKIE}=;`));
});

test("a rejected refresh on a public route clears the cookie and continues as a guest", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
  const response = await proxy(await request("/matches", session()));
  expect(response.headers.get("location")).toBeNull();
  expect(response.headers.get("set-cookie")).toMatch(new RegExp(`^${SESSION_COOKIE}=;`));
  // Server Components in this request must see the visitor as a guest, with their other cookies intact.
  expect(forwardedCookie(response)).toBe("theme=x");
});

// The API being slow or overloaded for a moment must not log everyone out.
test.each([408, 429, 500, 503])("a %i from the refresh endpoint keeps the session", async (status) => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status })));
  const response = await proxy(await request("/activity", session()));
  expect(response.headers.get("location")).toBeNull();
  expect(response.headers.get("set-cookie")).toBeNull();
});

// The API revokes the whole session family when one refresh token is used twice.
test("two concurrent requests with the same expiring session refresh once", async () => {
  const fetch = vi.fn(async () => refreshResponse());
  vi.stubGlobal("fetch", fetch);
  const data = session();
  const [first, second] = await Promise.all([proxy(await request("/activity", data)), proxy(await request("/notifications", data))]);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(first.headers.get("set-cookie")).toMatch(new RegExp(`^${SESSION_COOKIE}=`));
  expect(second.headers.get("set-cookie")).toMatch(new RegExp(`^${SESSION_COOKIE}=`));
});

test("an unreadable accessExpiresAt is refreshed rather than trusted forever", async () => {
  const fetch = vi.fn(async () => refreshResponse());
  vi.stubGlobal("fetch", fetch);
  await proxy(await request("/activity", session({ accessExpiresAt: "not-a-date" })));
  expect(fetch).toHaveBeenCalledTimes(1);
});

// The refresh call must give up instead of holding every navigation open while the API hangs.
test("the refresh call carries a timeout signal", async () => {
  const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => refreshResponse());
  vi.stubGlobal("fetch", fetch);
  await proxy(await request("/activity", session()));
  expect(fetch.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
});

// The API being down for a moment must not log everyone out.
test("an unreachable API keeps the session and lets the request through", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
  const response = await proxy(await request("/activity", session()));
  expect(response.headers.get("location")).toBeNull();
  expect(response.headers.get("set-cookie")).toBeNull();
});

test("an unreadable cookie is dropped and treated as no session", async () => {
  const req = new NextRequest(new URL("/activity", "http://web.test"), { headers: { cookie: `${SESSION_COOKIE}=garbage` } });
  const response = await proxy(req);
  expect(response.headers.get("location")).toBe("http://web.test/login?next=%2Factivity");
  expect(response.headers.get("set-cookie")).toMatch(new RegExp(`^${SESSION_COOKIE}=;`));
});

test("an expired refresh token counts as no session", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const response = await proxy(await request("/activity", session({ refreshExpiresAt: new Date(Date.now() - 1000).toISOString() })));
  expect(fetch).not.toHaveBeenCalled();
  expect(response.headers.get("location")).toBe("http://web.test/login?next=%2Factivity");
});
