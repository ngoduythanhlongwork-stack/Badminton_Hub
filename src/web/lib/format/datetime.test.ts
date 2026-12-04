import { beforeAll, expect, test } from "vitest";
import { formatMatchTime } from "./datetime";

beforeAll(() => {
  // A browser or server in another zone must not shift the match time (plan Review Focus 4).
  process.env.TZ = "America/New_York";
});

test("the runtime zone really is New York in this test", () => {
  expect(new Date("2026-12-05T12:00:00Z").getHours()).toBe(7);
});

test("match time uses the venue time zone, not the runtime zone", () => {
  expect(formatMatchTime("2026-12-05T12:00:00Z", "2026-12-05T14:00:00Z", "Asia/Ho_Chi_Minh")).toBe(
    "Thứ Bảy, 05/12/2026 · 19:00–21:00",
  );
});

test("a match that ends after midnight keeps the start date", () => {
  expect(formatMatchTime("2026-12-05T15:00:00Z", "2026-12-05T17:30:00Z", "Asia/Ho_Chi_Minh")).toBe(
    "Thứ Bảy, 05/12/2026 · 22:00–00:30",
  );
});
