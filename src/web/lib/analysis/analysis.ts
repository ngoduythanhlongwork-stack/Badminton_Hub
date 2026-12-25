import { playerCount, sideOfSlot, type Format, type Point, type Quad } from "./court";
import type { Track } from "./tracking";

/*
 * One analysed clip as it is kept in the browser. The video itself is never stored or uploaded:
 * only where each player stood, sample by sample. Numbers and remarks are worked out again from
 * the tracks each time the analysis is opened, so better rules apply to old clips too.
 */

/** Seconds between two samples of the clip. */
export const SAMPLE_INTERVAL = 0.2;
/** The experiment reads at most this much of a clip, in seconds. */
export const MAX_DURATION = 600;
export const MIN_DURATION = 3;
/** Below this many seconds the shares of time say little about how someone plays; the viewer says so. */
export const SHORT_CLIP = 30;

export type Analysis = {
  id: string;
  /** The account that made it: one browser can hold several people's clips. */
  owner: string;
  createdAt: string;
  title: string;
  format: Format;
  /** Seconds of the clip that were read. */
  duration: number;
  interval: number;
  /** The marked court corners, as shares of the frame's width and height. */
  corners: Quad;
  names: string[];
  /** Per player: x0, y0, x1, y1, … in centimetres. Empty when the player was never found. */
  tracks: number[][];
  /** Per player: share of samples in which they were actually found. */
  seen: number[];
  /**
   * The shots that were read: start and end in seconds, then the slots of who hit it and who it
   * reached (see `packShots`). Absent when shots were not read: a clip analysed before they could
   * be, or a browser that does not hand over played frames.
   */
  shots?: number[][];
};

export function packTracks(tracks: Track[]): Pick<Analysis, "tracks" | "seen"> {
  return {
    tracks: tracks.map((track) => track.points.flatMap((point) => [Math.round(point.x * 100), Math.round(point.y * 100)])),
    seen: tracks.map((track) => track.seen),
  };
}

export function unpackTracks(analysis: Pick<Analysis, "tracks" | "seen">): Track[] {
  return analysis.tracks.map((flat, slot) => {
    const points: Point[] = [];
    for (let i = 0; i + 1 < flat.length; i += 2) points.push({ x: flat[i] / 100, y: flat[i + 1] / 100 });
    return { points, seen: analysis.seen[slot] ?? 0 };
  });
}

/** "Người 1 · sân gần, bên trái": who a slot is before the player gives it a name. */
export function defaultNames(format: Format): string[] {
  return Array.from({ length: playerCount(format) }, (_, slot) => `Người ${slot + 1}`);
}

export function slotPlace(slot: number, format: Format): string {
  const side = sideOfSlot(slot, format) === "near" ? "Sân gần máy quay" : "Sân bên kia lưới";
  if (format === "SINGLES") return side;
  return `${side}, bên ${slot % 2 === 0 ? "trái" : "phải"} lúc bắt đầu`;
}

/** Where a player is at `seconds` into the clip, between the two nearest samples; null when never found. */
export function positionAt(track: Track, seconds: number, interval: number): Point | null {
  const { points } = track;
  if (points.length === 0) return null;
  const at = Math.min(Math.max(seconds / interval, 0), points.length - 1);
  const before = Math.floor(at);
  const after = Math.min(before + 1, points.length - 1);
  const t = at - before;
  return { x: points[before].x + (points[after].x - points[before].x) * t, y: points[before].y + (points[after].y - points[before].y) * t };
}

/** "1:05" for 65 seconds. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
