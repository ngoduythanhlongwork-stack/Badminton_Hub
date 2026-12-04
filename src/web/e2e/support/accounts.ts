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


/** Logs in straight against the API, for set-up the UI cannot do yet (blocking arrives in F9). */
export async function apiLogin(page: Page, email: string, password: string): Promise<{ accessToken: string; accountId: string }> {
  const login = await page.request.post(`${API_URL}/api/v1/auth/login`, { data: { email, password } });
  if (login.status() !== 200) throw new Error(`login returned ${login.status()}: ${await login.text()}`);
  const { accessToken } = (await login.json()) as { accessToken: string };
  const me = await page.request.get(`${API_URL}/api/v1/me`, { headers: { authorization: `Bearer ${accessToken}` } });
  const { account } = (await me.json()) as { account: { id: string } };
  return { accessToken, accountId: account.id };
}

/** A complete adult profile, as onboarding would leave it. */
export const PROFILE = {
  displayName: "Trần Thị Ánh Nguyệt",
  dateOfBirth: "1994-03-21",
  gender: "FEMALE",
  experience: "1_TO_3_YEARS",
  skillLevel: "INTERMEDIATE",
  preferredFormats: ["DOUBLES", "MIXED"],
  playStyles: ["SOCIAL"],
  usualPeriods: ["EVENING"],
  regularArea: "Quận 10",
} as const;

/** A verified account with a finished profile, made through the API. */
export async function createPlayer(
  page: Page,
  displayName: string = PROFILE.displayName,
  overrides: Partial<Record<keyof typeof PROFILE, unknown>> = {},
) {
  const { email, password } = await createVerifiedAccount(page);
  const { accessToken, accountId } = await apiLogin(page, email, password);
  const headers = { authorization: `Bearer ${accessToken}` };
  const saved = await page.request.put(`${API_URL}/api/v1/me/onboarding`, { headers, data: { ...PROFILE, ...overrides, displayName } });
  if (saved.status() !== 200) throw new Error(`onboarding returned ${saved.status()}: ${await saved.text()}`);
  const completed = await page.request.post(`${API_URL}/api/v1/me/onboarding/complete`, { headers });
  if (completed.status() !== 200) throw new Error(`complete returned ${completed.status()}: ${await completed.text()}`);
  return { email, password, accountId, accessToken, displayName };
}

/** Blocks another account as `blocker` (no UI until F9). */
export async function apiBlock(page: Page, blockerToken: string, accountId: string): Promise<void> {
  const blocked = await page.request.put(`${API_URL}/api/v1/me/blocks/${accountId}`, { headers: { authorization: `Bearer ${blockerToken}` } });
  if (blocked.status() !== 204) throw new Error(`block returned ${blocked.status()}: ${await blocked.text()}`);
}
