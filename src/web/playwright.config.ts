import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    locale: "vi-VN",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Runs the production build so the spec sees what ships (CI builds in an earlier step).
  // Set E2E_BASE_URL to test a server you started yourself.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: process.env.CI ? `npm run start -- --port ${port}` : `npm run build && npm run start -- --port ${port}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 240_000,
        // The server refuses to start without these (lib/env.ts). Test-only values; the API is not needed yet.
        env: {
          SESSION_SECRET: process.env.SESSION_SECRET ?? "e2e_only_session_secret_at_least_32_chars",
          API_BASE_URL: process.env.API_BASE_URL ?? "http://localhost:5080",
        },
      },
});
