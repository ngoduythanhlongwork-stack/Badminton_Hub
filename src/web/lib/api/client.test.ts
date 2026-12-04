import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, vi } from "vitest";
import { createApiClient, OPTIONAL_AUTH_OPERATIONS } from "./client";

const openapi = JSON.parse(readFileSync(fileURLToPath(new URL("../../../../docs/api/openapi.json", import.meta.url)), "utf8"));

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

test("the optional-auth list matches every operation the contract marks security: [{}, bearerAuth]", () => {
  const expected: string[] = [];
  for (const [path, item] of Object.entries<Record<string, { security?: object[] }>>(openapi.paths)) {
    for (const [method, op] of Object.entries(item)) {
      if (op.security?.some((s) => Object.keys(s).length === 0) && op.security.length > 1) {
        expected.push(`${method.toUpperCase()} ${path}`);
      }
    }
  }
  expect([...OPTIONAL_AUTH_OPERATIONS].sort()).toEqual(expected.sort());
});

test("attaches the session's bearer token and forwards X-Forwarded-For unchanged", async () => {
  const fetch = vi.fn<(req: Request) => Promise<Response>>(async () => json(200, { items: [] }));
  const client = createApiClient({ baseUrl: "http://api.test", accessToken: "tok", forwardedFor: "203.0.113.7, 10.0.0.2", fetch });
  await client.GET("/api/v1/me");
  const sent = fetch.mock.calls[0][0];
  expect(sent.headers.get("authorization")).toBe("Bearer tok");
  expect(sent.headers.get("x-forwarded-for")).toBe("203.0.113.7, 10.0.0.2");
});

test("sends no Authorization header without a session", async () => {
  const fetch = vi.fn<(req: Request) => Promise<Response>>(async () => json(200, { items: [] }));
  await createApiClient({ baseUrl: "http://api.test", fetch }).GET("/api/v1/matches");
  expect(fetch.mock.calls[0][0].headers.has("authorization")).toBe(false);
});

// A public match page must still render when the visitor's token has just expired.
test("expired token on an optional-auth route retries once without Authorization", async () => {
  const fetch = vi
    .fn<(req: Request) => Promise<Response>>()
    .mockResolvedValueOnce(json(401, { error: { code: "invalid_access_token", message: "Expired." } }))
    .mockResolvedValueOnce(json(200, { id: "m1" }));
  const client = createApiClient({ baseUrl: "http://api.test", accessToken: "stale", fetch });
  const { data } = await client.GET("/api/v1/matches/{matchID}", { params: { path: { matchID: "m1" } } });
  expect(data).toEqual({ id: "m1" });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[0][0].headers.get("authorization")).toBe("Bearer stale");
  expect(fetch.mock.calls[1][0].headers.has("authorization")).toBe(false);
});

test("expired token on a route that requires auth is not retried", async () => {
  const fetch = vi.fn<(req: Request) => Promise<Response>>(async () => json(401, { error: { code: "invalid_access_token", message: "Expired." } }));
  const client = createApiClient({ baseUrl: "http://api.test", accessToken: "stale", fetch });
  const { error } = await client.GET("/api/v1/me");
  expect(error).toMatchObject({ error: { code: "invalid_access_token" } });
  expect(fetch).toHaveBeenCalledTimes(1);
});
