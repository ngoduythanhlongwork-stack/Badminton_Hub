/**
 * Screenshots for looking at the game by eye. Not part of the pass/fail checks (`npm run e2e` skips this file):
 * run with `npx playwright test shots`, output in test-results/shots.
 */
import { test } from "@playwright/test";

test("@shots capture the main screens", async ({ page }, info) => {
  const dir = `test-results/shots/${info.project.name}`;
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.goto("/?debug=1&seed=5");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${dir}/1-title.png` });
  await page.getByRole("button", { name: "Đánh nhanh" }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/2-setup.png` });
  await page.getByRole("button", { name: "Vào trận" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dir}/3-serve.png` });
  if (info.project.name === "phone") {
    // The phone on its side, where the screen is shortest.
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${dir}/3-serve-landscape.png` });
    await page.setViewportSize({ width: 390, height: 844 });
  }

  await page.goto("/?auto=1&seed=5");
  await page.evaluate(() => (window as unknown as { __sanNha: { start: () => void } }).__sanNha.start());
  await page.waitForTimeout(2600);
  await page.screenshot({ path: `${dir}/4-rally.png` });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${dir}/5-rally.png` });
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${dir}/6-rally.png` });

  await page.goto("/?auto=1&speed=12&seed=5");
  await page.evaluate(() => (window as unknown as { __sanNha: { start: () => void } }).__sanNha.start());
  await page.waitForFunction(() => (window as unknown as { __sanNha: { screen: () => string } }).__sanNha.screen() === "result", null, { timeout: 100_000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${dir}/7-result.png` });
  // The second game of a full match is played from the other end, looking towards the street.
  await page.goto("/?auto=1&speed=12&seed=5");
  await page.evaluate(() => (window as unknown as { __sanNha: { start: (s: { format: string }) => void } }).__sanNha.start({ format: "full" }));
  await page.waitForFunction(
    () => {
      const w = (window as unknown as { __sanNha: { world: () => { ends: { A: number }; phase: string; rallyHits: number } | null } }).__sanNha.world();
      return w !== null && w.ends.A === -1 && w.phase === "rally" && w.rallyHits >= 2;
    },
    null,
    { timeout: 100_000 },
  );
  await page.screenshot({ path: `${dir}/8-other-end.png` });
  console.log(info.project.name, "console errors:", JSON.stringify(errors));
});
