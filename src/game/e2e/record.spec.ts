/**
 * Records the short clip the landing page shows, straight from the running game: computer-against-computer
 * rallies in the schoolyard and then in the tournament hall, each seen from three cameras. Not a check: run with
 * `npx playwright test record --workers=1`. It writes `src/web/public/media/huyen-thoai-san-cau-intro.{mp4|webm}` and its
 * opening frame as a poster image beside it.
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

/**
 * The clip is two matches, one after the other: the schoolyard, where the two women meet, then the tournament hall.
 * `RECORD_SEED` picks the matches; the run prints when somebody is in the air for a smash, so a seed can be chosen
 * that shows one.
 */
const SEED = process.env.RECORD_SEED ?? "28";
const PARTS = [
  { seconds: 7, start: { character: "ut-mai", venue: "yard" }, drift: 1 },
  { seconds: 9, start: { character: "ly-tong-vy", venue: "arena" }, drift: -1 },
] as const;

test("@record the landing page clip", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one recording");
  test.setTimeout(180_000);
  const out = resolve(import.meta.dirname, "../../web/public/media");
  mkdirSync(out, { recursive: true });

  await page.goto(`/?auto=1&seed=${SEED}`);

  const clip = await page.evaluate(
    (parts) =>
      new Promise<{ mime: string; base64: string; poster: string; jumps: string[] }>((done, fail) => {
        type Vec = { x: number; y: number; z: number };
        type Handle = {
          start: (s: object) => void;
          camera: (p: { position: Vec; target: Vec; fovDeg: number } | null) => void;
          world: () => { rallyHits: number; players: Record<"A" | "B", { pos: Vec; stroke: { lift: number; resolved: boolean } | null }> } | null;
        };
        const g = (window as unknown as { __sanNha: Handle }).__sanNha;
        const canvas = document.querySelector<HTMLCanvasElement>("canvas.sn-canvas");
        if (!canvas) return fail(new Error("no canvas"));
        const mime = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
        if (!mime) return fail(new Error("this browser records no video format"));
        const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: mime, videoBitsPerSecond: 1_400_000 });
        const chunks: Blob[] = [];
        recorder.ondataavailable = (e) => chunks.push(e.data);
        recorder.onstop = () => {
          const reader = new FileReader();
          reader.onload = () => done({ mime, base64: String(reader.result).split(",")[1] ?? "", poster, jumps });
          reader.readAsDataURL(new Blob(chunks, { type: mime }));
        };
        let poster = "";
        /** Each jump for a smash, as "part:side@seconds into the part", noted once as it starts. */
        const jumps: string[] = [];
        const inAir = { A: false, B: false };
        let part = -1;
        let began = 0;
        /** Frames to let pass once a match has its first serve away, so a part never opens on a half-built court. */
        let settle = 0;

        // The recorder stands still while the next match is set up, so the clip cuts straight from one court to the other.
        const open = () => {
          part += 1;
          const next = parts[part];
          if (!next) return recorder.stop();
          if (recorder.state === "recording") recorder.pause();
          g.start({ ...next.start, difficulty: "normal", format: "full" });
          settle = 12;
          requestAnimationFrame(wait);
        };
        // Let the first serve go, so each part opens on a rally.
        const wait = (now: number) => {
          if (g.world()?.rallyHits !== 1 || (settle -= 1) > 0) return requestAnimationFrame(wait);
          began = now;
          if (recorder.state === "inactive") recorder.start();
          else recorder.resume();
          requestAnimationFrame(frame);
        };
        const frame = (now: number) => {
          const { seconds, drift } = parts[part]!;
          const t = (now - began) / 1000;
          for (const side of ["A", "B"] as const) {
            const stroke = g.world()?.players[side].stroke;
            const up = !!stroke && stroke.lift > 0 && !stroke.resolved;
            if (up && !inAir[side]) jumps.push(`${part}:${side}@${t.toFixed(1)}`);
            inAir[side] = up;
          }
          // The poster is the clip's own opening picture, so nothing jumps when the clip starts to play. It is read
          // here, right after the game has drawn the frame and before the browser clears the drawing buffer.
          if (!poster && t > 0.1) poster = canvas.toDataURL("image/jpeg", 0.84).split(",")[1] ?? "";
          if (t < seconds * 0.38) {
            // The court from one end, drifting.
            const a = drift * (-0.5 + t * 0.12);
            g.camera({ position: { x: Math.sin(a) * 14, y: 4.8, z: Math.cos(a) * 14 }, target: { x: 0, y: 1.2, z: -1 }, fovDeg: 42 });
          } else if (t < seconds * 0.78) {
            // The view the game is played from.
            g.camera(null);
          } else {
            // Close on the near player.
            const p = g.world()?.players.A.pos ?? { x: 0, y: 0, z: 4 };
            const toNet = p.z > 0 ? -1 : 1;
            g.camera({ position: { x: p.x + 2.6, y: 1.5, z: p.z - toNet * 1.4 }, target: { x: p.x, y: 1.1, z: p.z + toNet * 0.6 }, fovDeg: 44 });
          }
          if (t < seconds) requestAnimationFrame(frame);
          else open();
        };
        open();
      }),
    PARTS,
  );
  const ext = clip.mime.startsWith("video/mp4") ? "mp4" : "webm";
  const file = resolve(out, `huyen-thoai-san-cau-intro.${ext}`);
  writeFileSync(file, Buffer.from(clip.base64, "base64"));

  writeFileSync(resolve(out, "huyen-thoai-san-cau-intro.jpg"), Buffer.from(clip.poster, "base64"));
  console.log(`RECORDED seed ${SEED} ${clip.mime} -> ${file} (${Math.round((clip.base64.length * 0.75) / 1024)} kB); jumps ${clip.jumps.join(" ") || "none"}`);
});
