import { beforeAll, describe, expect, test } from "vitest";
import { atTime, formatClock, formatMatchDay, formatMatchTime, formatTimeRange } from "./datetime";

beforeAll(() => {
  // A browser or server in another zone must not shift the match time (plan Review Focus 4).
  process.env.TZ = "America/New_York";
});

test("the runtime zone really is New York in this test", () => {
  expect(new Date("2026-12-05T12:00:00Z").getHours()).toBe(7);
});

test("match time uses the venue time zone, not the runtime zone", () => {
  expect(formatMatchTime("2026-12-05T12:00:00Z", "2026-12-05T14:00:00Z", "Asia/Ho_Chi_Minh")).toBe("Thứ Bảy, 05/12/2026 · 19:00–21:00");
});

test("a match that ends after midnight keeps the start date", () => {
  expect(formatMatchTime("2026-12-05T15:00:00Z", "2026-12-05T17:30:00Z", "Asia/Ho_Chi_Minh")).toBe("Thứ Bảy, 05/12/2026 · 22:00–00:30");
});

describe("match day and time range", () => {
  // Thursday 3 December 2026, 20:00 in Vietnam.
  const now = new Date("2026-12-03T13:00:00Z");

  test("time range in the venue's zone, not the reader's", () => {
    expect(formatTimeRange("2026-12-05T12:00:00Z", "2026-12-05T14:00:00Z", "Asia/Ho_Chi_Minh")).toBe("19:00–21:00");
  });

  test("today and tomorrow are named on the venue's calendar", () => {
    // 23:30 UTC on the 3rd is already 06:30 on Friday the 4th in Vietnam: tomorrow, not today.
    expect(formatMatchDay("2026-12-03T23:30:00Z", "Asia/Ho_Chi_Minh", now)).toBe("Ngày mai");
    expect(formatMatchDay("2026-12-03T14:00:00Z", "Asia/Ho_Chi_Minh", now)).toBe("Hôm nay");
  });

  test("later days carry the weekday and date", () => {
    expect(formatMatchDay("2026-12-05T12:00:00Z", "Asia/Ho_Chi_Minh", now)).toBe("Thứ Bảy, 05/12");
  });
});

describe("formatClock", () => {
  test("is the venue's wall clock, not the reader's: the cancel deadline must match the match's own times", () => {
    expect(formatClock("2026-12-09T06:46:00Z", "Asia/Ho_Chi_Minh")).toBe("13:46");
    expect(formatClock("2026-12-09T06:46:00Z", "America/New_York")).toBe("01:46");
  });
});

test("atTime puts the moment inside a sentence, on the venue's day even when UTC is still on the day before", () => {
  const now = new Date("2026-12-04T05:00:00Z");
  expect(atTime("2026-12-05T18:30:00Z", "Asia/Ho_Chi_Minh", now)).toBe("01:30, chủ Nhật, 06/12");
  expect(atTime("2026-12-04T12:00:00Z", "Asia/Ho_Chi_Minh", now)).toBe("19:00, hôm nay");
});
