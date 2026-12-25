import type { Page } from "@playwright/test";
import type { Analysis } from "../../lib/analysis/analysis";

/*
 * Video analyses live in the browser's IndexedDB, so a spec seeds one there instead of through the
 * API. Reading a real clip needs the 20 MB person detector and an H.264 decoder, which Playwright's
 * Chromium does not ship; that path is checked by hand (src/web/README.md).
 */

const SAMPLES = 301; // one minute at five samples a second

/** `count` samples of a player walking back and forth across the court at 2 m/s, 1 m from a baseline. */
function pacing(y: number): number[] {
  const flat: number[] = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    const lap = i % 20;
    const steps = lap <= 10 ? lap : 20 - lap;
    flat.push(100 + steps * 40, y);
  }
  return flat;
}

function standing(x: number, y: number): number[] {
  return Array.from({ length: SAMPLES }, () => [x, y]).flat();
}

/**
 * A one-minute doubles clip with known numbers:
 *  - Người 1 paces the near baseline: 120 m, always in the back third.
 *  - Người 2 stands still by the net: 0 m, always in the front third.
 *  - Người 3 stands mid-court beyond the net.
 *  - Người 4 stands at the far baseline and was seen in half the samples.
 * Four shots were read: Người 3 to Người 2 at 0:02 and at 0:20 (4.6 m apart), Người 2 to Người 4 at
 * 0:03 (6.9 m), Người 4 to Người 1 at 0:11 (11.9 m). None by Người 1.
 */
export function doublesAnalysis(owner: string, overrides: Partial<Analysis> = {}): Analysis {
  return {
    id: `e2e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    owner,
    createdAt: new Date().toISOString(),
    title: "Đôi nam tối thứ Năm sân Kỳ Hòa",
    format: "DOUBLES",
    duration: 60,
    interval: 0.2,
    corners: [
      { x: 0.11, y: 0.93 },
      { x: 0.88, y: 0.92 },
      { x: 0.61, y: 0.28 },
      { x: 0.39, y: 0.28 },
    ],
    names: ["Người 1", "Người 2", "Người 3", "Người 4"],
    tracks: [pacing(100), standing(450, 550), standing(150, 900), standing(450, 1240)],
    seen: [1, 1, 1, 0.5],
    shots: [
      [2, 2.6, 2, 1],
      [3, 3.5, 1, 3],
      [11.2, 12, 3, 0],
      [20, 20.6, 2, 1],
    ],
    ...overrides,
  };
}

/** Puts an analysis in this browser's store. The page must already be on the app's origin. */
export async function seedAnalysis(page: Page, analysis: Analysis): Promise<Analysis> {
  await page.evaluate(
    (record) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("badminton-hub-analysis", 1);
        open.onupgradeneeded = () => {
          open.result.createObjectStore("analyses", { keyPath: "id" }).createIndex("owner", "owner");
        };
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const transaction = open.result.transaction("analyses", "readwrite");
          transaction.objectStore("analyses").put(record);
          transaction.oncomplete = () => {
            open.result.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      }),
    analysis,
  );
  return analysis;
}
