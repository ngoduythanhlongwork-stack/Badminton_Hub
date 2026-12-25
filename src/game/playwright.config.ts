import { defineConfig } from "@playwright/test";

const PORT = 4173;

// The screenshot run is for looking at, not for passing or failing: it only runs when asked for by name
// (`npx playwright test shots`).
const wantShots = process.argv.some((arg) => arg.includes("shots"));

export default defineConfig({
  testDir: "e2e",
  testIgnore: wantShots ? [] : ["**/shots.spec.ts"],
  timeout: 120_000,
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // Headless Chromium has no GPU; this lets WebGL run on the software renderer.
    launchOptions: { args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
  },
  projects: [
    { name: "desktop", use: { browserName: "chromium", viewport: { width: 1920, height: 1080 } } },
    {
      name: "phone",
      use: { browserName: "chromium", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
    },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
