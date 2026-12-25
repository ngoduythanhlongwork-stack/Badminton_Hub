import { describe, expect, it } from "vitest";
import { clock, defaultNames, packTracks, positionAt, slotPlace, unpackTracks } from "./analysis";
import type { Track } from "./tracking";

describe("packTracks", () => {
  it("keeps positions to the centimetre and the share seen, through storage and back", () => {
    const tracks: Track[] = [
      {
        points: [
          { x: 1.234, y: 5.678 },
          { x: 2, y: 6.7 },
        ],
        seen: 0.9,
      },
      { points: [], seen: 0 },
    ];
    const packed = packTracks(tracks);
    expect(packed.tracks[0]).toEqual([123, 568, 200, 670]);
    expect(unpackTracks(packed)).toEqual([
      {
        points: [
          { x: 1.23, y: 5.68 },
          { x: 2, y: 6.7 },
        ],
        seen: 0.9,
      },
      { points: [], seen: 0 },
    ]);
  });
});

describe("positionAt", () => {
  const track: Track = {
    points: [
      { x: 0, y: 0 },
      { x: 2, y: 4 },
    ],
    seen: 1,
  };

  it("moves smoothly between two samples during playback", () => {
    expect(positionAt(track, 0.1, 0.2)).toEqual({ x: 1, y: 2 });
  });

  it("stays on the court's last known position past either end of the clip", () => {
    expect(positionAt(track, -1, 0.2)).toEqual({ x: 0, y: 0 });
    expect(positionAt(track, 99, 0.2)).toEqual({ x: 2, y: 4 });
  });

  it("has no position for a player who was never found", () => {
    expect(positionAt({ points: [], seen: 0 }, 1, 0.2)).toBeNull();
  });
});

describe("names", () => {
  it("numbers the players and says where each one started", () => {
    expect(defaultNames("DOUBLES")).toEqual(["Người 1", "Người 2", "Người 3", "Người 4"]);
    expect(slotPlace(1, "DOUBLES")).toBe("Sân gần máy quay, bên phải lúc bắt đầu");
    expect(slotPlace(2, "DOUBLES")).toBe("Sân bên kia lưới, bên trái lúc bắt đầu");
    expect(slotPlace(1, "SINGLES")).toBe("Sân bên kia lưới");
  });
});

describe("clock", () => {
  it("shows seconds as minutes and two-digit seconds", () => {
    expect(clock(65.9)).toBe("1:05");
    expect(clock(0)).toBe("0:00");
  });
});
