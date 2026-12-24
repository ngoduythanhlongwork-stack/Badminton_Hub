import { describe, expect, it } from "vitest";
import { insightsFor } from "./insights";
import type { AnalysisStats, PairStats, PlayerStats } from "./stats";

function player(overrides: Partial<PlayerStats> = {}): PlayerStats {
  return {
    side: "near",
    seen: 1,
    distance: 100,
    movingSeconds: 40,
    movingSpeed: 1.8,
    topSpeed: 4,
    depth: { front: 0.3, middle: 0.4, back: 0.3 },
    lateral: { left: 0.5, right: 0.5 },
    coverage: 0.5,
    heat: [],
    ...overrides,
  };
}

function singles(first: Partial<PlayerStats>): AnalysisStats {
  return { players: [player(first), player({ side: "far" })], pairs: [] };
}

function doubles(first: Partial<PlayerStats>, pair: PairStats | null = { frontBack: 0.5, spacing: 3 }): AnalysisStats {
  return {
    players: [player(first), player(), player({ side: "far" }), player({ side: "far" })],
    pairs: [pair, { frontBack: 0.5, spacing: 3 }],
  };
}

const titles = (stats: AnalysisStats, format: "SINGLES" | "DOUBLES", slot = 0) => insightsFor(slot, stats, format).map((i) => i.title);

describe("insightsFor", () => {
  it("quotes the measured share when a player camps at the back", () => {
    const [insight] = insightsFor(0, singles({ depth: { front: 0.1, middle: 0.26, back: 0.64 } }), "SINGLES");
    expect(insight.tone).toBe("improve");
    expect(insight.title).toBe("Ở cuối sân nhiều");
    expect(insight.body).toContain("64%");
  });

  it("reads time at the net as a role in doubles and as a risk in singles", () => {
    const atNet = { depth: { front: 0.55, middle: 0.3, back: 0.15 } };
    expect(insightsFor(0, doubles(atNet), "DOUBLES")[0]).toMatchObject({ tone: "note", title: "Chơi sát lưới nhiều" });
    expect(insightsFor(0, singles(atNet), "SINGLES")[0]).toMatchObject({ tone: "improve", title: "Đứng sát lưới nhiều" });
  });

  it("names the empty side for a singles player who stays on one side", () => {
    const insight = insightsFor(0, singles({ lateral: { left: 0.2, right: 0.8 } }), "SINGLES").find((i) => i.title.startsWith("Lệch"));
    expect(insight?.title).toBe("Lệch về bên phải");
    expect(insight?.body).toContain("bên trái hay bị trống");
  });

  it("does not fault a doubles player for holding their half", () => {
    const insight = insightsFor(0, doubles({ lateral: { left: 0.9, right: 0.1 } }), "DOUBLES").find((i) =>
      i.title.startsWith("Giữ nửa sân"),
    );
    expect(insight).toMatchObject({ tone: "note", title: "Giữ nửa sân bên trái" });
  });

  it("expects less of the half from each doubles partner than from a singles player", () => {
    expect(titles(singles({ coverage: 0.4 }), "SINGLES")).toContain("Di chuyển trong vùng hẹp");
    expect(titles(doubles({ coverage: 0.4 }), "DOUBLES")).not.toContain("Di chuyển trong vùng hẹp");
    expect(titles(doubles({ coverage: 0.6 }), "DOUBLES")).toContain("Phủ sân rộng");
  });

  it("tells both partners when the pair never changes formation", () => {
    const sideBySide = doubles({}, { frontBack: 0.1, spacing: 3 });
    expect(titles(sideBySide, "DOUBLES", 0)).toContain("Hai người gần như luôn đứng song song");
    expect(titles(sideBySide, "DOUBLES", 1)).toContain("Hai người gần như luôn đứng song song");
    // The other pair has its own numbers.
    expect(titles(sideBySide, "DOUBLES", 2)).toContain("Có đổi đội hình với đồng đội");
    expect(titles(doubles({}, { frontBack: 0.9, spacing: 3 }), "DOUBLES")).toContain("Hai người gần như luôn đứng trước–sau");
  });

  it("flags partners who crowd each other or leave the middle open, with the distance", () => {
    const close = insightsFor(0, doubles({}, { frontBack: 0.5, spacing: 1.84 }), "DOUBLES").find((i) => i.title === "Đứng gần đồng đội");
    expect(close?.body).toContain("1,8 m");
    expect(titles(doubles({}, { frontBack: 0.5, spacing: 5 }), "DOUBLES")).toContain("Đứng xa đồng đội");
  });

  it("warns when the numbers rest mostly on bridged gaps", () => {
    const insight = insightsFor(0, singles({ seen: 0.55 }), "SINGLES").at(-1);
    expect(insight).toMatchObject({ tone: "note", title: "Số liệu của người này kém tin cậy" });
    expect(insight?.body).toContain("55%");
  });

  it("says so, and nothing else, when the player was never found", () => {
    const insights = insightsFor(0, singles({ seen: 0, coverage: 0 }), "SINGLES");
    expect(insights).toHaveLength(1);
    expect(insights[0].title).toBe("Không tìm thấy người này trong video");
  });

  it("praises a balanced player without inventing a fault", () => {
    const insights = insightsFor(0, singles({ depth: { front: 0.25, middle: 0.5, back: 0.25 }, coverage: 0.75 }), "SINGLES");
    expect(insights.map((i) => i.tone)).toEqual(["good", "good"]);
  });
});
