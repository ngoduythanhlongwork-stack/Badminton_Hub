import { COURT_LENGTH, COURT_WIDTH, distance, NET_Y, playerCount, playersPerSide, type Format, type Point, type Side } from "./court";

/*
 * Turning "people found in each frame" into "where each player was". Players never cross the net,
 * so each side is tracked on its own: one or two slots that take the nearest fitting person in the
 * next frame. Shirt colour breaks ties when two partners cross paths. A slot with nobody fitting
 * stays empty for that frame; the gaps are filled afterwards.
 *
 * What it cannot do: tell a player from a bystander who stands inside the margins for the whole
 * clip. Someone beside the court is kept out when tracking starts and is a worse fit afterwards,
 * but can still be followed while the real player is hidden.
 */

export type Colour = [number, number, number];

/** Where a person's feet are on the floor, in court metres. */
export type Detection = Point & { score: number; colour?: Colour };

/** One entry per player slot for one frame: null when the player was not found. */
export type Frame = (Point | null)[];

/** People standing this far outside the lines still count as playing; further out they are bystanders. */
const SIDE_MARGIN = 1;
const BACK_MARGIN = 1.5;
/** The furthest a player moves between two samples a second apart, in metres. A gap widens the reach. */
const REACH_PER_SECOND = 8;
const MAX_REACH = 6;
/** A full colour mismatch (white shirt against black) weighs as much as this many metres. */
const COLOUR_WEIGHT = 1.5;
const COLOUR_MEMORY = 0.9;
/**
 * What leaving a slot empty costs, in metres. The same for every slot: were it tied to how long a
 * slot has been empty, a hidden player's slot would take the partner who is still in view.
 */
const MISS_COST = MAX_REACH;
/** Each metre a person stands outside the lines makes them this many metres worse a fit for a slot. */
const OUTSIDE_WEIGHT = 2;
/** Feet this close to a line still count as inside it when tracking starts. */
const START_TOLERANCE = 0.3;
/** Tracking of a side starts from people inside the lines; after this many seconds anyone in play will do. */
const START_PATIENCE = 2;
/** Feet seen through the net land up to about this far off in depth, so this close to the net either side may own them. */
const NET_BAND = 0.6;

type Slot = { last: Point; missed: number; colour: Colour | null };

function inPlay(point: Point): boolean {
  return (
    point.x >= -SIDE_MARGIN && point.x <= COURT_WIDTH + SIDE_MARGIN && point.y >= -BACK_MARGIN && point.y <= COURT_LENGTH + BACK_MARGIN
  );
}

/** Metres outside the court's lines; 0 on the court. */
function outside(point: Point): number {
  return Math.hypot(Math.max(0, -point.x, point.x - COURT_WIDTH), Math.max(0, -point.y, point.y - COURT_LENGTH));
}

function colourGap(a: Colour | null, b: Colour | undefined): number {
  if (!a || !b) return 0;
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 441.7;
}

/** Every way to give `slots` slots a different candidate each, or nobody (-1). */
function assignments(slots: number, candidates: number): number[][] {
  let partial: number[][] = [[]];
  for (let slot = 0; slot < slots; slot += 1) {
    const next: number[][] = [];
    for (const chosen of partial) {
      next.push([...chosen, -1]);
      for (let candidate = 0; candidate < candidates; candidate += 1) {
        if (!chosen.includes(candidate)) next.push([...chosen, candidate]);
      }
    }
    partial = next;
  }
  return partial;
}

export class Tracker {
  private readonly perSide: number;
  private readonly sides: Record<Side, Slot[] | null> = { near: null, far: null };
  /** Frames each side has waited for its players to show up inside the lines. */
  private readonly waited: Record<Side, number> = { near: 0, far: 0 };

  /** `interval` is the time between two frames pushed, in seconds. */
  constructor(
    format: Format,
    private readonly interval: number,
  ) {
    this.perSide = playersPerSide(format);
  }

  /** Feeds one frame's people; answers where each slot's player is in that frame. */
  push(detections: Detection[]): Frame {
    const bySide: Record<Side, Detection[]> = { near: [], far: [] };
    for (const detection of detections) {
      if (inPlay(detection)) bySide[this.sideFor(detection)].push(detection);
    }
    const frame: Frame = [];
    for (const side of ["near", "far"] as const) {
      frame.push(
        ...this.pushSide(
          side,
          bySide[side].sort((a, b) => b.score - a.score),
        ),
      );
    }
    return frame;
  }

  /** Which side of the net a person belongs to. Right at the net, the side whose player was last nearest. */
  private sideFor(detection: Detection): Side {
    const byLine: Side = detection.y < NET_Y ? "near" : "far";
    const { near, far } = this.sides;
    if (Math.abs(detection.y - NET_Y) > NET_BAND || !near || !far) return byLine;
    const gap = (slots: Slot[]) => Math.min(...slots.map((slot) => distance(slot.last, detection)));
    const toNear = gap(near);
    const toFar = gap(far);
    if (toNear === toFar) return byLine;
    return toNear < toFar ? "near" : "far";
  }

  private pushSide(side: Side, candidates: Detection[]): (Point | null)[] {
    const slots = this.sides[side];
    if (!slots) {
      // Tracking of a side starts on the first frame that shows all its players inside the lines, left
      // to right: whoever sits beside the court is in most frames too, and must not be taken for a player.
      const patient = this.waited[side] * this.interval < START_PATIENCE;
      const starters = patient ? candidates.filter((d) => outside(d) <= START_TOLERANCE) : candidates;
      if (starters.length < this.perSide) {
        this.waited[side] += 1;
        return new Array<null>(this.perSide).fill(null);
      }
      // Sorting is stable, so people equally far outside stay in order of score.
      const first = [...starters]
        .sort((a, b) => outside(a) - outside(b))
        .slice(0, this.perSide)
        .sort((a, b) => a.x - b.x);
      this.sides[side] = first.map((d) => ({ last: { x: d.x, y: d.y }, missed: 0, colour: d.colour ?? null }));
      return first.map((d) => ({ x: d.x, y: d.y }));
    }

    const reach = slots.map((slot) => Math.min(MAX_REACH, REACH_PER_SECOND * this.interval * (slot.missed + 1)));
    let best: number[] = slots.map(() => -1);
    let bestCost = Infinity;
    for (const option of assignments(slots.length, candidates.length)) {
      let cost = 0;
      for (let i = 0; i < slots.length; i += 1) {
        if (option[i] < 0) {
          cost += MISS_COST;
          continue;
        }
        const candidate = candidates[option[i]];
        const moved = distance(slots[i].last, candidate);
        cost +=
          moved > reach[i]
            ? Infinity
            : moved + COLOUR_WEIGHT * colourGap(slots[i].colour, candidate.colour) + OUTSIDE_WEIGHT * outside(candidate);
      }
      if (cost < bestCost) {
        bestCost = cost;
        best = option;
      }
    }

    return slots.map((slot, i) => {
      if (best[i] < 0) {
        slot.missed += 1;
        return null;
      }
      const found = candidates[best[i]];
      slot.last = { x: found.x, y: found.y };
      slot.missed = 0;
      if (found.colour) {
        const seen = found.colour;
        slot.colour = slot.colour ? (slot.colour.map((value, k) => COLOUR_MEMORY * value + (1 - COLOUR_MEMORY) * seen[k]) as Colour) : seen;
      }
      return { x: found.x, y: found.y };
    });
  }
}

export type Track = {
  /** One position per frame, gaps filled and jitter smoothed. Empty when the player was never found. */
  points: Point[];
  /** Share of frames in which the player was actually found, 0–1. */
  seen: number;
};

/** Half-width of the smoothing window, in frames: a moving average over 2 × this + 1 frames. */
const SMOOTHING = 2;

/**
 * One track per player slot from the frames a Tracker answered. A missing stretch is bridged in a
 * straight line (held at the nearest known position at either end), then the path is averaged over
 * a short window: a box's bottom edge trembles by a few centimetres every frame, and summing that
 * tremble would invent distance nobody ran.
 */
export function finishTracks(frames: Frame[], format: Format): Track[] {
  const tracks: Track[] = [];
  for (let slot = 0; slot < playerCount(format); slot += 1) {
    const raw = frames.map((frame) => frame[slot] ?? null);
    const known = raw.flatMap((point, index) => (point ? [index] : []));
    if (known.length === 0) {
      tracks.push({ points: [], seen: 0 });
      continue;
    }
    const filled: Point[] = [];
    let after = 0;
    for (let index = 0; index < raw.length; index += 1) {
      while (after < known.length && known[after] < index) after += 1;
      const next = known[Math.min(after, known.length - 1)];
      const previous = known[after === 0 ? 0 : raw[index] ? after : after - 1];
      const a = raw[previous]!;
      const b = raw[next]!;
      const t = next === previous ? 0 : (index - previous) / (next - previous);
      filled.push({ x: a.x + (b.x - a.x) * Math.min(Math.max(t, 0), 1), y: a.y + (b.y - a.y) * Math.min(Math.max(t, 0), 1) });
    }
    const points = filled.map((_, index) => {
      const from = Math.max(0, index - SMOOTHING);
      const to = Math.min(filled.length - 1, index + SMOOTHING);
      let x = 0;
      let y = 0;
      for (let k = from; k <= to; k += 1) {
        x += filled[k].x;
        y += filled[k].y;
      }
      return { x: x / (to - from + 1), y: y / (to - from + 1) };
    });
    tracks.push({ points, seen: known.length / raw.length });
  }
  return tracks;
}
