import { defineConfig } from "@playwright/test";

// Windows now and then reserves a range of ports that 4173 falls in (`netsh interface ipv4 show excludedportrange
// protocol=tcp`); `E2E_PORT` moves the preview server out of it.
const PORT = Number(process.env.E2E_PORT ?? 4173);

// The screenshot runs are for looking at, not for passing or failing: they only run when asked for by name
// (`npx playwright test shots`, `closeups`, `perf`, `record`).
const LOOK_AT = ["shots", "closeups", "perf", "record"];
const wanted = LOOK_AT.filter((name) => process.argv.some((arg) => arg.includes(name)));

export default defineConfig({
  testDir: "e2e",
  testIgnore: LOOK_AT.filter((name) => !wanted.includes(name)).map((name) => `**/${name}.spec.ts`),
  timeout: 120_000,
  fullyParallel: true,
  // The scene is drawn in software here, on the processor. More than two browsers at once starve each other and
  // the match runs too slowly for the checks that wait on it.
  workers: process.env.CI ? 1 : 2,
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
