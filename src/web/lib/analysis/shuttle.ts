import { sideOfSlot, type Format } from "./court";
import type { Rect } from "./frame";

/*
 * Reading shots from a clip. The shuttle is the small white thing that is somewhere else in every
 * frame, so it is looked for in the difference between neighbouring frames, away from the players
 * (who move and are bright too). Sightings that line up into a steady flight are kept; a flight
 * that leaves one player and arrives at a player across the net is a shot.
 *
 * What it cannot do: one camera does not tell how high the shuttle is, so a flight is only drawn
 * between the two players it joins, never where the shuttle was above the floor. And a shuttle
 * that is hidden behind a player, leaves the picture or is lost against a pale wall is not a shot
 * here: on rallies filmed from behind the baseline, checked against a camera above the court,
 * about half of the shots of open rallies were read and almost none of fast exchanges at the net,
 * fewer than half in all; those read were between the right sides. Pieces of a flight are not
 * glued back together: tried, it joined a shot to the next one as often as not.
 */

/** The shuttle is looked for in a picture this many pixels wide: enough to see it, small enough to read every frame. */
export const SEARCH_WIDTH = 640;
/** Frames closer together than this are skipped: the shuttle has to move its own length between two frames to show. */
export const FRAME_GAP = 0.025;

/** How much brighter than the frame before and the frame after a pixel must be, out of 255. */
const THRESHOLD = 12;
/** With more of the picture than this changing at once, the camera moved or the scene was cut. */
const BUSY_SHARE = 0.05;
/** A shuttle is at most this large in the picture, as shares of the picture's width. */
const MAX_AREA = 1 / 6000;
const MAX_SIDE = 1 / 25;

/** A person's box is widened by these shares of itself: arms, a raised racket, shoes. */
const GROW_SIDE = 0.18;
const GROW_TOP = 0.18;
const GROW_BOTTOM = 0.05;

/** How far a new sighting may be from the last one of a flight, in picture widths a second. */
const FIRST_REACH = 2.6;
/** Once a flight has a speed: how far from where it should be now, as a share of that speed, and at least this. */
const SPEED_SLACK = 0.6;
const SLOW_REACH = 0.24;
/** A flight not seen for longer than this many seconds has ended. */
const LOST_AFTER = 0.11;
const MIN_SIGHTINGS = 5;
/** A flight goes somewhere: at least this share of the picture's width from start to end. */
const MIN_TRAVEL = 0.012;
/** With more free spots than this in one frame, what moves there is not one shuttle: another court, a crowd, noise. */
const MAX_SPOTS = 40;
/** Three frames further apart than this many seconds are not compared: frames were missed in between. */
const NEIGHBOURS_WITHIN = 0.15;

/** A swing: every sighting this close to one person, in their own heights, and over within this many seconds. */
const SWING_REACH = 0.35;
const SWING_TIME = 0.45;
/** A flight starts or ends "at" a player when it is this close to their box, in their own heights. */
const PLAYER_REACH = 0.75;
/** No shot is in the air for longer than this, in seconds. */
const LONGEST_FLIGHT = 3;

export type Spot = { x: number; y: number };
export type Sighting = Spot & { time: number };
/** A person in the search picture; `slot` is the player they are, or null for someone who is not playing. */
export type Person = Rect & { slot: number | null };
export type PeopleSample = { time: number; people: Person[] };
/** A shot: who hit it and when, who it reached and when. Times in seconds, players by slot. */
export type Shot = { start: number; end: number; from: number; to: number };

/** Brightness of an RGBA picture, one byte a pixel. */
export function toLuma(rgba: Uint8ClampedArray | Uint8Array, into: Uint8Array): void {
  for (let i = 0, at = 0; i < into.length; i += 1, at += 4) {
    into[i] = (rgba[at] * 77 + rgba[at + 1] * 150 + rgba[at + 2] * 29) >> 8;
  }
}

/**
 * Small bright things in `current` that were not there in the frame before nor in the frame after:
 * their centres, in pixels. All three are brightness pictures of the same size.
 */
export function movingSpots(before: Uint8Array, current: Uint8Array, after: Uint8Array, width: number, height: number): Spot[] {
  const size = width * height;
  const mask = new Uint8Array(size);
  const lit: number[] = [];
  for (let i = 0; i < size; i += 1) {
    const value = current[i];
    if (value - before[i] > THRESHOLD && value - after[i] > THRESHOLD) {
      mask[i] = 1;
      lit.push(i);
    }
  }
  if (lit.length > size * BUSY_SHARE) return [];

  const maxArea = width * width * MAX_AREA;
  const maxSide = width * MAX_SIDE;
  const spots: Spot[] = [];
  const stack: number[] = [];
  for (const first of lit) {
    if (mask[first] !== 1) continue;
    mask[first] = 2;
    stack.push(first);
    let area = 0;
    let sumX = 0;
    let sumY = 0;
    let left = width;
    let right = 0;
    let top = height;
    let bottom = 0;
    while (stack.length > 0) {
      const at = stack.pop()!;
      const x = at % width;
      const y = (at - x) / width;
      area += 1;
      sumX += x;
      sumY += y;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny += 1) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx += 1) {
          const next = ny * width + nx;
          if (mask[next] === 1) {
            mask[next] = 2;
            stack.push(next);
          }
        }
      }
    }
    if (area <= maxArea && right - left + 1 <= maxSide && bottom - top + 1 <= maxSide) spots.push({ x: sumX / area, y: sumY / area });
  }
  return spots;
}

/** The spots that are not on a person or just around one. */
export function offPeople(spots: Spot[], people: Rect[]): Spot[] {
  return spots.filter(
    (spot) =>
      !people.some(
        (box) =>
          spot.x >= box.x - box.width * GROW_SIDE &&
          spot.x <= box.x + box.width * (1 + GROW_SIDE) &&
          spot.y >= box.y - box.height * GROW_TOP &&
          spot.y <= box.y + box.height * (1 + GROW_BOTTOM),
      ),
  );
}

/** The last sample at or before `time`; the first one when there is none. Samples are in time order. */
function sampleIndex(samples: PeopleSample[], time: number): number {
  let low = 0;
  let high = samples.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (samples[middle].time <= time) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** Everyone who may be standing somewhere at `time`: the people of the sample before it and of the one after. */
export function peopleAround(samples: PeopleSample[], time: number): Person[] {
  if (samples.length === 0) return [];
  const at = sampleIndex(samples, time);
  const after = samples[at + 1];
  return after ? [...samples[at].people, ...after.people] : samples[at].people;
}

/** The people of the sample nearest to `time`. */
function peopleAt(samples: PeopleSample[], time: number): Person[] {
  if (samples.length === 0) return [];
  const at = sampleIndex(samples, time);
  const after = samples[at + 1];
  return after && after.time - time < time - samples[at].time ? after.people : samples[at].people;
}

const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Strings sightings into flights, a frame at a time and in time order: `add` takes the free spots
 * of the next frame, `flights` gives what has been found so far. `width` is the picture's width in
 * pixels. Flicker and things that go nowhere are dropped as soon as they are lost, so a long clip
 * costs no more to remember than its flights.
 */
export function flightLinker(width: number) {
  const kept: Sighting[][] = [];
  let open: Sighting[][] = [];
  const isFlight = (track: Sighting[]) => track.length >= MIN_SIGHTINGS && apart(track[0], track[track.length - 1]) > MIN_TRAVEL * width;

  function add(time: number, spots: Spot[]) {
    if (spots.length > MAX_SPOTS) return;
    const taken = new Set<number>();
    const still: Sighting[][] = [];
    // The longest flight chooses first: a stray spot must not take the shuttle's next sighting.
    for (const track of [...open].sort((a, b) => b.length - a.length)) {
      const last = track[track.length - 1];
      const gap = time - last.time;
      if (gap > LOST_AFTER) {
        if (isFlight(track)) kept.push(track);
        continue;
      }
      let expected: Spot = last;
      let reach = FIRST_REACH * width * gap;
      if (track.length >= 2) {
        const previous = track[track.length - 2];
        const span = last.time - previous.time;
        const speedX = (last.x - previous.x) / span;
        const speedY = (last.y - previous.y) / span;
        expected = { x: last.x + speedX * gap, y: last.y + speedY * gap };
        reach = Math.max(SLOW_REACH * width, SPEED_SLACK * Math.hypot(speedX, speedY)) * gap;
      }
      let best = -1;
      let bestGap = reach;
      spots.forEach((spot, k) => {
        if (taken.has(k)) return;
        const off = apart(spot, expected);
        if (off < bestGap) {
          best = k;
          bestGap = off;
        }
      });
      if (best >= 0) {
        taken.add(best);
        track.push({ time, x: spots[best].x, y: spots[best].y });
      }
      still.push(track);
    }
    spots.forEach((spot, k) => {
      if (!taken.has(k)) still.push([{ time, x: spot.x, y: spot.y }]);
    });
    open = still;
  }

  const flights = () => [...kept, ...open.filter(isFlight)].sort((a, b) => a[0].time - b[0].time);
  return { add, flights };
}

/**
 * Reads flights out of a clip's frames. `add` takes the next frame, its moment in seconds and its
 * picture as RGBA bytes, `width` by `height` pixels; `samples` say where the people are in that
 * picture. A frame is compared with the one before and the one after it, so what moved in a frame
 * is known one frame late, and belongs to the moment of the middle frame of the three.
 */
export function flightReader(width: number, height: number, samples: PeopleSample[]) {
  // The last three frames, the oldest overwritten: brightness and the moment each was shown.
  const lumas = [0, 1, 2].map(() => new Uint8Array(width * height));
  const times = [0, 0, 0];
  const linker = flightLinker(width);
  let read = 0;

  function add(time: number, rgba: Uint8ClampedArray | Uint8Array) {
    const newest = read % 3;
    const before = (newest + 1) % 3;
    const current = (newest + 2) % 3;
    toLuma(rgba, lumas[newest]);
    times[newest] = time;
    read += 1;
    if (read < 3 || time - times[before] > NEIGHBOURS_WITHIN) return;
    const spots = movingSpots(lumas[before], lumas[current], lumas[newest], width, height);
    linker.add(times[current], offPeople(spots, peopleAround(samples, times[current])));
  }

  return { add, flights: linker.flights };
}

/** Pixels between a spot and a box; 0 inside it. */
function gapTo(spot: Spot, box: Rect): number {
  return Math.hypot(Math.max(box.x - spot.x, 0, spot.x - box.x - box.width), Math.max(box.y - spot.y, 0, spot.y - box.y - box.height));
}

/**
 * The player a sighting is at, if it is at one. Seen from behind, a far player often stands right
 * above a near player's head in the picture and both are within reach: the one whose box is nearer
 * in the picture has it. Measured in their own heights the near player, who is large, would claim
 * everything around the far one.
 */
function playerAt(sighting: Sighting, samples: PeopleSample[]): number | null {
  let slot: number | null = null;
  let nearest = Number.POSITIVE_INFINITY;
  for (const person of peopleAt(samples, sighting.time)) {
    if (person.slot === null || person.height <= 0) continue;
    const gap = gapTo(sighting, person);
    if (gap <= PLAYER_REACH * person.height && gap < nearest) {
      slot = person.slot;
      nearest = gap;
    }
  }
  return slot;
}

function isSwing(track: Sighting[], samples: PeopleSample[]): boolean {
  if (track[track.length - 1].time - track[0].time > SWING_TIME) return false;
  const people = peopleAt(samples, track[track.length >> 1].time);
  return people.some((person) => track.every((sighting) => gapTo(sighting, person) < SWING_REACH * person.height));
}

/**
 * The shots among the flights: those that leave one player and reach a player across the net.
 * `samples` say where everyone was, in the same picture as the flights and in time order.
 */
export function findShots(tracklets: Sighting[][], samples: PeopleSample[], format: Format): Shot[] {
  const flights = tracklets.filter((track) => !isSwing(track, samples));
  // There is one shuttle: of two flights at the same moment, the longer one is it.
  const single: Sighting[][] = [];
  for (const track of flights.sort((a, b) => b.length - a.length)) {
    const start = track[0].time;
    const end = track[track.length - 1].time;
    const clash = single.some((kept) => {
      const keptStart = kept[0].time;
      const keptEnd = kept[kept.length - 1].time;
      // Half of the shorter of the two: a thin trail that lasts long must not slip past a short, dense flight.
      return Math.min(end, keptEnd) - Math.max(start, keptStart) > 0.5 * Math.min(end - start, keptEnd - keptStart);
    });
    if (!clash) single.push(track);
  }

  const shots: Shot[] = [];
  for (const track of single.sort((a, b) => a[0].time - b[0].time)) {
    const start = track[0];
    const end = track[track.length - 1];
    if (end.time - start.time > LONGEST_FLIGHT) continue;
    const from = playerAt(start, samples);
    const to = playerAt(end, samples);
    if (from === null || to === null || sideOfSlot(from, format) === sideOfSlot(to, format)) continue;
    // The next hit ends the flight before it, whatever the trail of that flight seemed to do afterwards.
    const before = shots[shots.length - 1];
    if (before && before.end > start.time) before.end = start.time;
    shots.push({ start: start.time, end: end.time, from, to });
  }
  return shots.filter((shot) => shot.end > shot.start);
}

/** Shots as they are kept in the record: start, end, from, to; times to a hundredth of a second. */
export function packShots(shots: Shot[]): number[][] {
  const round = (seconds: number) => Math.round(seconds * 100) / 100;
  return shots.map((shot) => [round(shot.start), round(shot.end), shot.from, shot.to]);
}

/** Null when the clip was analysed without reading shots. In time order; entries that make no sense are left out. */
export function unpackShots(packed: number[][] | undefined, players = Number.POSITIVE_INFINITY): Shot[] | null {
  if (!Array.isArray(packed)) return null;
  const shots: Shot[] = [];
  for (const entry of packed) {
    if (!Array.isArray(entry) || entry.length < 4) continue;
    const [start, end, from, to] = entry;
    const isSlot = (slot: number) => Number.isInteger(slot) && slot >= 0 && slot < players;
    if (Number.isFinite(start) && Number.isFinite(end) && end > start && isSlot(from) && isSlot(to)) shots.push({ start, end, from, to });
  }
  return shots.sort((a, b) => a.start - b.start);
}

/** The latest shot hit by `time`: its place in the list, or -1 before the first. Shots are in time order. */
export function shotAt(shots: Shot[], time: number): number {
  let found = -1;
  for (let k = 0; k < shots.length && shots[k].start <= time; k += 1) found = k;
  return found;
}

/**
 * How far along its way the shuttle of a shot is at `time`, from 0 at the hit to 1 on arrival.
 * A shuttle leaves the racket fast and slows all the way, so it is past halfway early.
 */
export function flightShare(shot: Shot, time: number): number {
  const share = Math.min(1, Math.max(0, (time - shot.start) / (shot.end - shot.start)));
  return 1 - (1 - share) ** 2;
}
