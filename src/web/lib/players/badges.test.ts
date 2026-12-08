import { describe, expect, test } from "vitest";
import { earnedOn, knownBadges, progressText, type Badge } from "./badges";

const badge = (overrides: Partial<Badge> = {}): Badge => ({
  code: "PRESENT_10",
  earned: false,
  progress: 3,
  target: 10,
  earnedAt: null,
  ...overrides,
});

describe("badges", () => {
  // The earned date is the day the match ended in Vietnam, not in UTC: a 23:30 match must not read as the next day's.
  test("the earned date is Vietnam's calendar day", () => {
    expect(earnedOn("2026-12-08T16:30:00Z")).toBe("08/12/2026");
    expect(earnedOn("2026-12-08T17:30:00Z")).toBe("09/12/2026");
  });

  test("progress is capped at the target and names its unit", () => {
    expect(progressText(badge())).toBe("3/10 kèo");
    expect(progressText(badge({ code: "NEW_PARTNERS", progress: 12 }))).toBe("10/10 người");
  });

  // A badge added to the API before this client knows its name is left out instead of shown nameless.
  test("unknown codes are dropped", () => {
    expect(knownBadges([badge(), badge({ code: "STREAK" as Badge["code"] })])).toHaveLength(1);
  });
});
