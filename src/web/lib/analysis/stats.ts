import {
  COURT_LENGTH,
  COURT_WIDTH,
  depthFromNet,
  distance,
  NET_Y,
  onPictureLeft,
  playersPerSide,
  sideOfSlot,
  type Format,
  type Point,
  type Side,
} from "./court";
import type { Track } from "./tracking";

/*
 * What can honestly be measured from where a player's feet were: how far they moved, how fast,
 * and which parts of their half they stood in. Nothing here knows about the shuttle or the shots.
 */

/** The heat map's grid over the whole court: 6 columns across, 14 rows along, about a metre a cell. */
export const HEAT_COLUMNS = 6;
export const HEAT_ROWS = 14;

/** Slower than this is standing or shuffling, not moving, in metres per second. */
const MOVING_ABOVE = 0.5;
/**
 * Movement is measured over stretches this long, in seconds, not sample by sample: the tremble of a
 * standing player's box goes back and forth within one stretch, while a real step carries across it.
 */
const MOTION_WINDOW = 0.4;
/** A third of a half court: nearer the net than this is "at the net", beyond two of them is "at the back". */
const THIRD = NET_Y / 3;
/** A cell counts as covered once the player spent this share of the clip in it. */
const COVERED_FROM = 0.005;

export type PlayerStats = {
  side: Side;
  /** Share of frames in which the player was actually found, 0–1. */
  seen: number;
  /** Metres covered while moving faster than a shuffle. */
  distance: number;
  /** Seconds spent moving faster than a shuffle. */
  movingSeconds: number;
  /** Metres per second while moving; 0 when the player never moved. */
  movingSpeed: number;
  /** Metres per second: the speed only 5% of the samples exceed, so one bad frame does not set it. */
  topSpeed: number;
  /** Shares of the clip by distance from the net; they sum to 1. */
  depth: { front: number; middle: number; back: number };
  /** Shares of the clip in the left and right halves of the court as drawn; they sum to 1. */
  lateral: { left: number; right: number };
  /** Share of the metre cells of the player's own half they spent time in, 0–1. */
  coverage: number;
  /** Share of the clip spent in each cell of the heat grid, row by row from the near baseline. */
  heat: number[];
};

export type PairStats = {
  /** Share of the clip the partners stood one in front of the other, rather than side by side. */
  frontBack: number;
  /** Mean metres between the partners. */
  spacing: number;
};

function cellOf(point: Point): number {
  const column = Math.min(HEAT_COLUMNS - 1, Math.max(0, Math.floor((point.x / COURT_WIDTH) * HEAT_COLUMNS)));
  const row = Math.min(HEAT_ROWS - 1, Math.max(0, Math.floor((point.y / COURT_LENGTH) * HEAT_ROWS)));
  return row * HEAT_COLUMNS + column;
}

export function playerStats(track: Track, side: Side, interval: number): PlayerStats {
  const heat = new Array<number>(HEAT_COLUMNS * HEAT_ROWS).fill(0);
  const empty: PlayerStats = {
    side,
    seen: 0,
    distance: 0,
    movingSeconds: 0,
    movingSpeed: 0,
    topSpeed: 0,
    depth: { front: 0, middle: 0, back: 0 },
    lateral: { left: 0, right: 0 },
    coverage: 0,
    heat,
  };
  const { points } = track;
  if (points.length === 0) return empty;

  const stride = Math.max(1, Math.round(MOTION_WINDOW / interval));
  let movingDistance = 0;
  let movingSeconds = 0;
  const speeds: number[] = [];
  for (let from = 0; from < points.length - 1; from += stride) {
    const to = Math.min(from + stride, points.length - 1);
    const step = distance(points[from], points[to]);
    const seconds = (to - from) * interval;
    const speed = step / seconds;
    speeds.push(speed);
    if (speed > MOVING_ABOVE) {
      movingDistance += step;
      movingSeconds += seconds;
    }
  }
  speeds.sort((a, b) => a - b);

  const depth = { front: 0, middle: 0, back: 0 };
  let left = 0;
  for (const point of points) {
    const fromNet = depthFromNet(point);
    if (fromNet < THIRD) depth.front += 1;
    else if (fromNet < 2 * THIRD) depth.middle += 1;
    else depth.back += 1;
    if (onPictureLeft(point)) left += 1;
    heat[cellOf(point)] += 1;
  }
  const total = points.length;
  const shares = heat.map((count) => count / total);
  const ownRows = side === "near" ? [0, HEAT_ROWS / 2] : [HEAT_ROWS / 2, HEAT_ROWS];
  let covered = 0;
  for (let row = ownRows[0]; row < ownRows[1]; row += 1) {
    for (let column = 0; column < HEAT_COLUMNS; column += 1) {
      if (shares[row * HEAT_COLUMNS + column] >= COVERED_FROM) covered += 1;
    }
  }

  const movingSpeed = movingSeconds === 0 ? 0 : movingDistance / movingSeconds;
  // The fastest 5% of stretches are dropped as tracking jumps. In a short clip that can drop the only
  // quick one, so the top speed is never shown below the speed while moving.
  const fastStep = speeds.length === 0 ? 0 : speeds[Math.min(speeds.length - 1, Math.floor(speeds.length * 0.95))];

  return {
    side,
    seen: track.seen,
    distance: movingDistance,
    movingSeconds,
    movingSpeed,
    topSpeed: Math.max(fastStep, movingSpeed),
    depth: { front: depth.front / total, middle: depth.middle / total, back: depth.back / total },
    lateral: { left: left / total, right: 1 - left / total },
    coverage: covered / ((HEAT_ROWS / 2) * HEAT_COLUMNS),
    heat: shares,
  };
}

/** null unless both partners were found at some point. */
export function pairStats(a: Track, b: Track): PairStats | null {
  const frames = Math.min(a.points.length, b.points.length);
  if (frames === 0) return null;
  let frontBack = 0;
  let spacing = 0;
  for (let i = 0; i < frames; i += 1) {
    const p = a.points[i];
    const q = b.points[i];
    if (Math.abs(p.y - q.y) > Math.abs(p.x - q.x)) frontBack += 1;
    spacing += distance(p, q);
  }
  return { frontBack: frontBack / frames, spacing: spacing / frames };
}

export type AnalysisStats = {
  players: PlayerStats[];
  /** Doubles only: one entry per side, near then far. */
  pairs: (PairStats | null)[];
};

export function analysisStats(tracks: Track[], format: Format, interval: number): AnalysisStats {
  const players = tracks.map((track, slot) => playerStats(track, sideOfSlot(slot, format), interval));
  const pairs = playersPerSide(format) === 2 ? [pairStats(tracks[0], tracks[1]), pairStats(tracks[2], tracks[3])] : [];
  return { players, pairs };
}
