/**
 * Close-up screenshots of the characters at chosen moments of a rally. For looking at, like `shots.spec.ts`:
 * run with `npx playwright test closeups`, output in test-results/closeups.
 */
import { test, type Page } from "@playwright/test";

type Handle = {
  start: (s?: Record<string, string>) => void;
  advance: (seconds: number) => void;
  world: () => { time: number; phase: string; players: Record<string, { pos: { x: number; z: number }; stroke: null | { family: string; startedAt: number; hitAt: number } }> } | null;
  camera: (pose: unknown) => void;
};

/** Runs the match forward until `when` holds for the given side's player, then looks at that player from `from`. */
async function capture(page: Page, path: string, side: "A" | "B", when: string, from: { right: number; up: number; front: number }) {
  const found = await page.evaluate(
    ([side, when, from]) => {
      const g = (window as unknown as { __sanNha: Handle }).__sanNha;
      const test = new Function("w", "p", "s", `return ${when as string}`) as (w: unknown, p: unknown, s: unknown) => boolean;
      const f = from as { right: number; up: number; front: number };
      for (let i = 0; i < 60 * 90; i += 1) {
        g.camera(null);
        g.advance(1 / 60);
        const w = g.world();
        if (!w) return false;
        const p = w.players[side as string]!;
        if (test(w, p, p.stroke)) {
          // "front" is towards the net from the player, so the face is in view.
          const toNet = p.pos.z > 0 ? -1 : 1;
          g.camera({
            position: { x: p.pos.x + f.right * -toNet, y: f.up, z: p.pos.z + f.front * toNet },
            target: { x: p.pos.x, y: 1.0, z: p.pos.z },
            fovDeg: 38,
          });
          g.advance(0);
          return true;
        }
      }
      return false;
    },
    [side, when, from] as const,
  );
  if (!found) console.log("never happened:", path);
  else await page.screenshot({ path });
}

test("@closeups characters at chosen moments", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one size is enough for a close look");
  // Every step of the search is drawn, and the software renderer is slow.
  test.setTimeout(600_000);
  await page.setViewportSize({ width: 1100, height: 900 });
  const dir = "test-results/closeups";
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  const windup = "s && w.time > s.startedAt + 0.5 * (s.hitAt - s.startedAt) && w.time < s.hitAt";
  const contact = "s && w.time >= s.hitAt && w.time < s.hitAt + 0.03";

  for (const character of ["ti-lua", "anh-hai"]) {
    await page.goto("/?auto=1&hold=1&seed=11");
    await page.evaluate((c) => (window as unknown as { __sanNha: Handle }).__sanNha.start({ character: c }), character);
    const shot = (name: string, side: "A" | "B", when: string, from = { right: 1.3, up: 1.3, front: 3 }) => capture(page, `${dir}/${character}-${name}.png`, side, when, from);
    await shot("1-ready", "A", "w.time > 0.1");
    await shot("2-ready-back", "A", "w.time > 0.1", { right: 0.8, up: 1.6, front: -3 });
    await shot("3-serve-contact", "A", contact);
    await shot("4-overhead-windup", "A", `${windup} && s.family === 'overhead'`);
    await shot("5-overhead-contact", "A", `${contact} && s.family === 'overhead'`);
    await shot("6-under-contact", "A", `${contact} && s.family === 'under'`, { right: 2.2, up: 1.0, front: 2.6 });
    await shot("7-side-contact", "A", `${contact} && s.family === 'side'`);
    await shot("8-run", "A", "Math.hypot(p.vel.x, p.vel.z) > 3.5 && !s", { right: 2.6, up: 1.0, front: 1.6 });
    await shot("9-point", "A", "w.phase === 'point' && w.time > w.phaseSince + 0.45");
    await shot("9-point-foe", "B", "w.phase === 'point' && w.time > w.phaseSince + 0.45");
  }
  console.log("console errors:", JSON.stringify(errors));
});
