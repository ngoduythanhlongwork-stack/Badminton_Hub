import { describe, expect, test } from "vitest";
import { feeText, levelRange, levelRank, openSlots, reasonLabels } from "./labels";

describe("match labels", () => {
  test("SAME_AREA says the area matches, never that the match is near (the API does not measure distance)", () => {
    expect(reasonLabels(["SAME_AREA"])).toEqual(["Cùng khu vực"]);
    expect(reasonLabels(["SAME_AREA"]).join(" ")).not.toMatch(/gần/);
  });

  test("keeps the API's order and leaves out a reason the web does not know, instead of showing a code", () => {
    expect(reasonLabels(["USUAL_TIME", "NEW_REASON_V2", "SKILL_MATCH"])).toEqual(["Đúng giờ bạn hay chơi", "Cùng trình độ"]);
  });

  test("levels follow the onboarding catalogue: 1 is Mới chơi, 6 is Thi đấu", () => {
    expect(levelRank("BEGINNER")).toBe(1);
    expect(levelRank("COMPETITIVE")).toBe(6);
    expect(levelRange(3, 5)).toBe("Trung bình – Khá");
    expect(levelRange(4, 4)).toBe("Trung bình+");
    expect(levelRange(1, 6)).toBe("Mọi trình độ");
  });

  test("open slots never go negative, and a free match says so", () => {
    expect(openSlots({ capacity: 8, occupied: 6 })).toBe(2);
    expect(openSlots({ capacity: 4, occupied: 5 })).toBe(0);
    expect(feeText({ feeMinor: 0, currency: "VND" })).toBe("Miễn phí");
    expect(feeText({ feeMinor: 80000, currency: "VND" })).toBe("80.000 ₫/người");
  });
});
