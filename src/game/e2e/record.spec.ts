/**
 * Records the short clip the landing page shows, straight from the running game: a computer-against-computer
 * rally seen from three cameras. Not a check: run with `npx playwright test record --workers=1`. It writes
 * `src/web/public/media/san-nha-intro.{mp4|webm}` and its opening frame as a poster image beside it.
 *
 * It drives the Edge that ships with Windows, because the Chromium that Playwright downloads cannot encode H.264
 * and an MP4 is the one format every phone plays.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "@playwright/test";

test.use({
  channel: "msedge",
  viewport: { width: 960, height: 540 },
  deviceScaleFactor: 1,
  launchOptions: { args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] },
});

const SECONDS = 12;

test("@record the landing page clip", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one recording");
  test.setTimeout(120_000);
  const out = resolve(import.meta.dirname, "../../web/public/media");
  mkdirSync(out, { recursive: true });

  await page.goto("/?auto=1&seed=21");
  await page.evaluate(() => (window as unknown as { __sanNha: { start: (s: object) => void } }).__sanNha.start({ difficulty: "normal", format: "full" }));
  // Let the first serve go, so the clip opens on a rally.
  await page.waitForFunction(() => (window as unknown as { __sanNha: { world: () => { rallyHits: number } | null } }).__sanNha.world()?.rallyHits === 1);

  const clip = await page.evaluate(
    (seconds) =>
      new Promise<{ mime: string; base64: string; poster: string }>((done, fail) => {
        type Vec = { x: number; y: number; z: number };
        const g = (window as unknown as { __sanNha: { camera: (p: { position: Vec; target: Vec; fovDeg: number } | null) => void; world: () => { players: { A: { pos: Vec } } } | null } }).__sanNha;
        const canvas = document.querySelector<HTMLCanvasElement>("canvas.sn-canvas");
        if (!canvas) return fail(new Error("no canvas"));
        const mime = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
        if (!mime) return fail(new Error("this browser records no video format"));
        const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: mime, videoBitsPerSecond: 1_400_000 });
        const chunks: Blob[] = [];
        recorder.ondataavailable = (e) => chunks.push(e.data);
        recorder.onstop = () => {
          const reader = new FileReader();
          reader.onload = () => done({ mime, base64: String(reader.result).split(",")[1] ?? "", poster });
          reader.readAsDataURL(new Blob(chunks, { type: mime }));
        };
        const began = performance.now();
        let poster = "";
        const frame = (now: number) => {
          const t = (now - began) / 1000;
          // The poster is the clip's own opening picture, so nothing jumps when the clip starts to play. It is read
          // here, right after the game has drawn the frame and before the browser clears the drawing buffer.
          if (!poster && t > 0.1) poster = canvas.toDataURL("image/jpeg", 0.84).split(",")[1] ?? "";
          if (t < 4) {
            // The yard from the street end, drifting.
            const a = -0.5 + t * 0.12;
            g.camera({ position: { x: Math.sin(a) * 14, y: 4.8, z: Math.cos(a) * 14 }, target: { x: 0, y: 1.2, z: -1 }, fovDeg: 42 });
          } else if (t < 9) {
            // The view the game is played from.
            g.camera(null);
          } else {
            // Close on the near player.
            const p = g.world()?.players.A.pos ?? { x: 0, y: 0, z: 4 };
            const toNet = p.z > 0 ? -1 : 1;
            g.camera({ position: { x: p.x + 2.6, y: 1.5, z: p.z - toNet * 1.4 }, target: { x: p.x, y: 1.1, z: p.z + toNet * 0.6 }, fovDeg: 44 });
          }
          if (t < seconds) requestAnimationFrame(frame);
          else recorder.stop();
        };
        recorder.start();
        requestAnimationFrame(frame);
      }),
    SECONDS,
  );
  const ext = clip.mime.startsWith("video/mp4") ? "mp4" : "webm";
  const file = resolve(out, `san-nha-intro.${ext}`);
  writeFileSync(file, Buffer.from(clip.base64, "base64"));

  writeFileSync(resolve(out, "san-nha-intro.jpg"), Buffer.from(clip.poster, "base64"));
  console.log(`RECORDED ${clip.mime} -> ${file} (${Math.round((clip.base64.length * 0.75) / 1024)} kB)`);
});
