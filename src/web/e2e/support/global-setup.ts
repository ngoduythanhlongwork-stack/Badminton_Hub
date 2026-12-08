import { spawnSync } from "node:child_process";
import path from "node:path";
import { request } from "@playwright/test";
import { latestLink } from "./mailpit";

/*
 * One admin account for the whole run, so specs can publish venues and approve Hosts (plan F5 needs
 * real matches). The account is created once per database and made admin with cmd/bootstrap-admin,
 * which only works while nobody holds any permission yet: CI's database is fresh every run, and a
 * local database keeps the same account between runs. If another admin already exists locally, set
 * E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD to that account instead.
 *
 * Workers inherit E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD and E2E_ADMIN_READY from here and log in themselves
 * (e2e/support/seed.ts), because an access token lasts only 15 minutes. A run without the API (the
 * landing spec alone) skips this.
 */

const API_URL = process.env.E2E_API_URL ?? "http://localhost:5080";
const EMAIL = process.env.E2E_ADMIN_EMAIL ?? "e2e-admin@example.com";
// Test-only credentials for a throwaway database; never a real account.
const PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "e2e-admin-local-password";
const NEEDED = ["venues.manage.global", "identity.organizer.review", "identity.account.manage"];

type Permission = { permission: string };

export default async function globalSetup() {
  // Its own source address (worker 0 never occurs in e2e/support/test.ts), for the API's per-source limits.
  const api = await request.newContext({ extraHTTPHeaders: { "x-forwarded-for": `10.${process.env.E2E_RUN_OCTET ?? 1}.0.1` } });
  try {
    const ready = await api.get(`${API_URL}/ready`).catch(() => null);
    if (!ready?.ok()) {
      console.warn(`[e2e] API not reachable at ${API_URL}; specs that seed matches will fail.`);
      return;
    }

    async function login(): Promise<string | null> {
      const response = await api.post(`${API_URL}/api/v1/auth/login`, { data: { email: EMAIL, password: PASSWORD } });
      return response.ok() ? ((await response.json()) as { accessToken: string }).accessToken : null;
    }
    async function permissions(token: string): Promise<{ id: string; granted: string[] }> {
      const me = await (await api.get(`${API_URL}/api/v1/me`, { headers: { authorization: `Bearer ${token}` } })).json();
      return { id: me.account.id, granted: (me.permissions as Permission[]).map((item) => item.permission) };
    }

    let token = await login();
    if (!token) {
      const registered = await api.post(`${API_URL}/api/v1/auth/register`, { data: { email: EMAIL, password: PASSWORD } });
      if (registered.status() !== 201) throw new Error(`admin register returned ${registered.status()}: ${await registered.text()}`);
      const link = await latestLink(EMAIL, "/verify-email");
      const verified = await api.post(`${API_URL}/api/v1/auth/verify-email`, {
        data: { token: new URL(link, "http://web.invalid").searchParams.get("token") },
      });
      if (!verified.ok()) throw new Error(`admin verify returned ${verified.status()}: ${await verified.text()}`);
      token = await login();
      if (!token) throw new Error(`Could not log in as ${EMAIL} after registering it`);
    }

    const { id, granted } = await permissions(token);
    if (!NEEDED.every((permission) => granted.includes(permission))) {
      if (!process.env.DATABASE_URL || !process.env.IDENTITY_TOKEN_SECRET) {
        throw new Error("Making the E2E admin needs DATABASE_URL and IDENTITY_TOKEN_SECRET (the API's own values); see src/web/README.md.");
      }
      const bootstrap = spawnSync("go", ["run", "./cmd/bootstrap-admin"], {
        cwd: path.resolve(__dirname, "../../../backend"),
        env: { ...process.env, ADMIN_ACCOUNT_ID: id, ADMIN_BOOTSTRAP_RATIONALE: "E2E seed admin" },
        encoding: "utf8",
      });
      if (bootstrap.status !== 0) {
        throw new Error(
          `bootstrap-admin failed (${bootstrap.stderr.trim()}). If this database already has an admin, set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD to it.`,
        );
      }
    }
    process.env.E2E_ADMIN_EMAIL = EMAIL;
    process.env.E2E_ADMIN_PASSWORD = PASSWORD;
    process.env.E2E_ADMIN_READY = "1";
  } finally {
    await api.dispose();
  }
}
