/**
 * Frame times of a computer-against-computer match on this machine's graphics card. A measurement to read, not a
 * pass/fail check: run with `npx playwright test perf --workers=1`, numbers are printed.
 */
import { test } from "@playwright/test";

// The other checks run on the software renderer so that they work anywhere; this one asks for the real card.
test.use({ launchOptions: { args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] } });

for (const venue of ["yard", "arena"] as const) test(`@perf frame times over a 30 second match, ${venue}`, async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.goto("/?auto=1&seed=5");
  const card = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "unknown";
  });
  await page.evaluate((v) => (window as unknown as { __sanNha: { start: (s: { venue: string }) => void } }).__sanNha.start({ venue: v }), venue);
  const result = await page.evaluate(
    () =>
      new Promise<{ frames: number; mean: number; p50: number; p99: number; worst: number; stats: unknown; screen: string }>((done) => {
        const g = (window as unknown as { __sanNha: { stats: () => unknown; screen: () => string; start: () => void } }).__sanNha;
        const times: number[] = [];
        let last = performance.now();
        const began = last;
        const tick = (now: number) => {
          times.push(now - last);
          last = now;
          // Keep a match on screen for the whole measurement.
          if (g.screen() === "result") g.start();
          if (now - began < 30_000) requestAnimationFrame(tick);
          else {
            const sorted = times.slice(5).sort((a, b) => a - b);
            const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]!;
            done({ frames: sorted.length, mean: sorted.reduce((a, b) => a + b, 0) / sorted.length, p50: at(0.5), p99: at(0.99), worst: sorted[sorted.length - 1]!, stats: g.stats(), screen: g.screen() });
          }
        };
        requestAnimationFrame(tick);
      }),
  );
  const size = page.viewportSize();
  console.log(`PERF ${venue} ${info.project.name} ${size?.width}x${size?.height} card="${card}" ${JSON.stringify(result)}`);
});
