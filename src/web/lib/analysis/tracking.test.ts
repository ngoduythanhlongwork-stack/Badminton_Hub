import { describe, expect, it } from "vitest";
import { finishTracks, Tracker, type Detection, type Frame } from "./tracking";

const person = (x: number, y: number, extra: Partial<Detection> = {}): Detection => ({ x, y, score: 0.9, ...extra });

describe("Tracker", () => {
  it("numbers a doubles game near side first, each side left to right", () => {
    const tracker = new Tracker("DOUBLES", 0.2);
    const frame = tracker.push([person(4.5, 10), person(4, 2), person(1.5, 11), person(2, 3)]);
    expect(frame).toEqual([
      { x: 2, y: 3 },
      { x: 4, y: 2 },
      { x: 1.5, y: 11 },
      { x: 4.5, y: 10 },
    ]);
  });

  it("keeps each player in their own slot whatever order the detector lists people in", () => {
    const tracker = new Tracker("DOUBLES", 0.2);
    tracker.push([person(2, 3), person(4, 2), person(1.5, 11), person(4.5, 10)]);
    const frame = tracker.push([person(4.4, 10.2), person(4.1, 2.2), person(2.1, 3.3), person(1.6, 11.1)]);
    expect(frame).toEqual([
      { x: 2.1, y: 3.3 },
      { x: 4.1, y: 2.2 },
      { x: 1.6, y: 11.1 },
      { x: 4.4, y: 10.2 },
    ]);
  });

  it("ignores people off the court: the next court's players and whoever is watching", () => {
    const tracker = new Tracker("SINGLES", 0.2);
    const frame = tracker.push([person(-4, 3, { score: 0.99 }), person(3, 3), person(3, 10), person(3, 17, { score: 0.99 })]);
    expect(frame).toEqual([
      { x: 3, y: 3 },
      { x: 3, y: 10 },
    ]);
  });

  it("leaves a slot empty for a frame rather than jump to someone far away", () => {
    const tracker = new Tracker("SINGLES", 0.2);
    tracker.push([person(1, 1), person(3, 10)]);
    // The near player is hidden; someone walks past the other corner of that half.
    const frame = tracker.push([person(5.5, 6), person(3, 10)]);
    expect(frame[0]).toBeNull();
    expect(frame[1]).toEqual({ x: 3, y: 10 });
  });

  it("finds a player again after a gap, reaching further the longer they were hidden", () => {
    const tracker = new Tracker("SINGLES", 0.2);
    tracker.push([person(1, 1), person(3, 10)]);
    tracker.push([person(3, 10)]);
    tracker.push([person(3, 10)]);
    const frame = tracker.push([person(3.5, 3), person(3, 10)]);
    expect(frame[0]).toEqual({ x: 3.5, y: 3 });
  });

  it("tells crossing partners apart by shirt colour", () => {
    const white: Detection["colour"] = [240, 240, 240];
    const blue: Detection["colour"] = [30, 60, 200];
    const far = [person(2, 10), person(4, 10)];
    const tracker = new Tracker("DOUBLES", 0.2);
    tracker.push([person(2.6, 3, { colour: white }), person(3.4, 3, { colour: blue }), ...far]);
    // They swap places within one frame: by distance alone each slot would keep its spot.
    const frame = tracker.push([person(2.7, 3, { colour: blue }), person(3.3, 3, { colour: white }), ...far]);
    expect(frame[0]).toEqual({ x: 3.3, y: 3 });
    expect(frame[1]).toEqual({ x: 2.7, y: 3 });
  });

  it("keeps a hidden partner's slot empty: the partner still in view stays in their own slot", () => {
    // The far pair hide each other often. Giving the visible player to the hidden one's slot would
    // put both tracks on one person and report the pair as standing together.
    const tracker = new Tracker("DOUBLES", 0.2);
    tracker.push([person(1, 2), person(3, 2), person(1, 10), person(4, 10)]);
    for (let frame = 0; frame < 12; frame += 1) {
      const [left, right] = tracker.push([person(1, 2), person(1, 10), person(4, 10)]);
      expect(left).toEqual({ x: 1, y: 2 });
      expect(right).toBeNull();
    }
    // Back in view where they were hidden: they take their own slot again.
    const [left, right] = tracker.push([person(1.1, 2), person(3.4, 2.5), person(1, 10), person(4, 10)]);
    expect(left).toEqual({ x: 1.1, y: 2 });
    expect(right).toEqual({ x: 3.4, y: 2.5 });
  });

  it("starts a side from people inside the lines, not from someone sitting beside the court", () => {
    const tracker = new Tracker("DOUBLES", 0.2);
    const watching = person(6.8, 3, { score: 0.98 });
    // One partner is not found yet: the person on the bench must not be taken for them.
    expect(tracker.push([person(2, 3), watching, person(2, 10), person(4, 10)]).slice(0, 2)).toEqual([null, null]);
    const frame = tracker.push([person(2, 3), person(4, 4), watching, person(2, 10), person(4, 10)]);
    expect(frame.slice(0, 2)).toEqual([
      { x: 2, y: 3 },
      { x: 4, y: 4 },
    ]);
  });

  it("starts with a player outside the lines when nobody else turns up for two seconds", () => {
    const tracker = new Tracker("SINGLES", 0.2);
    const behindBaseline = person(3, -0.8);
    for (let frame = 0; frame < 10; frame += 1) expect(tracker.push([behindBaseline, person(3, 10)])[0]).toBeNull();
    expect(tracker.push([behindBaseline, person(3, 10)])[0]).toEqual({ x: 3, y: -0.8 });
  });

  it("keeps a player who leans over the net on their own side", () => {
    // Feet seen through the net land up to half a metre off in depth: the net line alone cannot say whose they are.
    const tracker = new Tracker("SINGLES", 0.2);
    tracker.push([person(3, 6.4), person(3, 7.6)]);
    expect(tracker.push([person(3, 6.85)])).toEqual([{ x: 3, y: 6.85 }, null]);

    const other = new Tracker("SINGLES", 0.2);
    other.push([person(3, 2), person(3, 7.2)]);
    expect(other.push([person(3, 2.1), person(3, 6.5)])).toEqual([
      { x: 3, y: 2.1 },
      { x: 3, y: 6.5 },
    ]);
  });

  it("waits for a side until all its players are in view", () => {
    const tracker = new Tracker("DOUBLES", 0.2);
    const frame = tracker.push([person(2, 3), person(1.5, 11), person(4.5, 10)]);
    expect(frame).toEqual([null, null, { x: 1.5, y: 11 }, { x: 4.5, y: 10 }]);
  });
});

describe("finishTracks", () => {
  it("bridges a hidden stretch in a straight line and says how much was really seen", () => {
    const frames: Frame[] = [
      [{ x: 0, y: 1 }, null],
      [null, null],
      [null, null],
      [null, null],
      [{ x: 4, y: 1 }, null],
    ];
    const [near, far] = finishTracks(frames, "SINGLES");
    expect(near.seen).toBeCloseTo(0.4);
    // Smoothing keeps the middle of a straight walk where it is.
    expect(near.points[2].x).toBeCloseTo(2, 6);
    expect(near.points[2].y).toBeCloseTo(1, 6);
    expect(far).toEqual({ points: [], seen: 0 });
  });

  it("holds the first known position before a player is first seen", () => {
    const frames: Frame[] = [
      [null, null],
      [null, null],
      [{ x: 3, y: 2 }, null],
      [{ x: 3, y: 2 }, null],
    ];
    const [near] = finishTracks(frames, "SINGLES");
    expect(near.points).toHaveLength(4);
    expect(near.points[0]).toEqual({ x: 3, y: 2 });
  });

  it("smooths the tremble of a standing player, so no distance is invented", () => {
    const frames: Frame[] = Array.from({ length: 40 }, (_, index) => [{ x: 3 + (index % 2 ? 0.08 : -0.08), y: 2 }, null]);
    const [near] = finishTracks(frames, "SINGLES");
    let travelled = 0;
    for (let i = 1; i < near.points.length; i += 1) travelled += Math.abs(near.points[i].x - near.points[i - 1].x);
    // Raw, the tremble adds up to 6.2 m over these 40 frames.
    expect(travelled).toBeLessThan(1.5);
  });
});
