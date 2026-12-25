import { describe, expect, it } from "vitest";
import { inServiceCourt, inSinglesCourt, netHeightAt } from "../src/sim/court";

describe("court", () => {
  it("has a net that sags from the posts to the centre", () => {
    expect(netHeightAt(0)).toBeCloseTo(1.524, 6);
    expect(netHeightAt(3.05)).toBeCloseTo(1.55, 6);
    expect(netHeightAt(-3.05)).toBeCloseTo(1.55, 6);
  });

  it("counts the singles lines as in and the doubles alley as out", () => {
    expect(inSinglesCourt(2.59, 6.7, 1)).toBe(true);
    expect(inSinglesCourt(2.7, 1, 1)).toBe(false);
    expect(inSinglesCourt(0, 6.8, 1)).toBe(false);
    expect(inSinglesCourt(0, -1, 1)).toBe(false);
    expect(inSinglesCourt(0, -1, -1)).toBe(true);
  });

  it("puts the right service court on the receiver's own right", () => {
    expect(inServiceCourt(1, 3, 1, "right")).toBe(true);
    expect(inServiceCourt(-1, 3, 1, "right")).toBe(false);
    expect(inServiceCourt(-1, 3, 1, "left")).toBe(true);
    expect(inServiceCourt(-1, -3, -1, "right")).toBe(true);
    expect(inServiceCourt(1, -3, -1, "right")).toBe(false);
  });

  it("rejects a serve that falls short of the short service line and accepts one on the back line", () => {
    expect(inServiceCourt(1, 1.9, 1, "right")).toBe(false);
    expect(inServiceCourt(1, 6.7, 1, "right")).toBe(true);
    expect(inServiceCourt(1, 6.8, 1, "right")).toBe(false);
  });
});
