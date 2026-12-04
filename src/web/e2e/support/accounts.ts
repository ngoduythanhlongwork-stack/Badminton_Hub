import { test, type Page, type TestInfo } from "@playwright/test";
import { latestLink } from "./mailpit";

const API_URL = process.env.E2E_API_URL ?? "http://localhost:5080";
let counter = 0;

/** A fresh address per call, unique across workers and runs: e2e-<worker>-<timestamp>-<n>@example.com. */
export function uniqueEmail(testInfo: TestInfo): string {
  counter += 1;
  return `e2e-${testInfo.workerIndex}-${Date.now()}-${counter}@example.com`;
}

/** 12–128 characters is the API's rule (D-10); this one is 20. */
export const PASSWORD = "cau-long-toi-nay-2026";

/**
 * Registers and verifies an account straight against the API (with this worker's X-Forwarded-For),
 * so specs that only need a signed-in player skip the registration screens.
 */
export async function createVerifiedAccount(page: Page): Promise<{ email: string; password: string }> {
  const email = uniqueEmail(test.info());
  const registered = await page.request.post(`${API_URL}/api/v1/auth/register`, { data: { email, password: PASSWORD } });
  if (registered.status() !== 201) throw new Error(`register returned ${registered.status()}: ${await registered.text()}`);
  const link = await latestLink(email, "/verify-email");
  const token = new URL(link, "http://web.invalid").searchParams.get("token");
  const verified = await page.request.post(`${API_URL}/api/v1/auth/verify-email`, { data: { token } });
  if (verified.status() !== 200) throw new Error(`verify-email returned ${verified.status()}: ${await verified.text()}`);
  return { email, password: PASSWORD };
}

