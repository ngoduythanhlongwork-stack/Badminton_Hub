import { describe, expect, it } from "vitest";
import {
  findShots,
  flightLinker,
  flightReader,
  flightShare,
  movingSpots,
  offPeople,
  packShots,
  peopleAround,
  shotAt,
  toLuma,
  unpackShots,
  type PeopleSample,
  type Person,
  type Sighting,
  type Spot,
} from "./shuttle";

const WIDTH = 640;
const HEIGHT = 360;

/** A grey picture with bright (or dark) squares painted on it; `wide` makes one a streak. */
function picture(squares: { x: number; y: number; side?: number; wide?: number; value?: number }[], ground = 60): Uint8Array {
  const pixels = new Uint8Array(WIDTH * HEIGHT).fill(ground);
  for (const { x, y, side = 2, wide = side, value = 230 } of squares) {
    for (let dy = 0; dy < side; dy += 1) for (let dx = 0; dx < wide; dx += 1) pixels[(y + dy) * WIDTH + x + dx] = value;
  }
  return pixels;
}

describe("toLuma", () => {
  it("reads brightness the way the eye weighs colours: green most, blue least", () => {
    const into = new Uint8Array(4);
    toLuma(new Uint8ClampedArray([255, 255, 255, 255, 0, 255, 0, 255, 0, 0, 255, 255, 0, 0, 0, 255]), into);
    expect(into[0]).toBe(255);
    expect(into[1]).toBeGreaterThan(into[2]);
    expect(into[3]).toBe(0);
  });
});

describe("movingSpots", () => {
  it("finds a small bright thing that is somewhere else in the frame before and the frame after", () => {
    const spots = movingSpots(picture([{ x: 10, y: 10 }]), picture([{ x: 20, y: 12 }]), picture([{ x: 30, y: 15 }]), WIDTH, HEIGHT);
    expect(spots).toEqual([{ x: 20.5, y: 12.5 }]);
  });

  it("leaves out what stands still: court lines, lamps, a shuttle lying on the floor", () => {
    const still = { x: 40, y: 30 };
    expect(movingSpots(picture([still]), picture([still]), picture([still]), WIDTH, HEIGHT)).toEqual([]);
  });

  it("leaves out dark things that move: the shuttle is the white thing in the picture", () => {
    const dark = (x: number) => picture([{ x, y: 20, value: 5 }], 200);
    expect(movingSpots(dark(10), dark(20), dark(30), WIDTH, HEIGHT)).toEqual([]);
  });

  it("leaves out moving things far larger than a shuttle: a white shirt, a towel", () => {
    const shirt = (x: number) => picture([{ x, y: 10, side: 12 }]);
    expect(movingSpots(shirt(2), shirt(20), shirt(40), WIDTH, HEIGHT)).toEqual([]);
  });

  it("leaves out a long thin streak, small as it is in all: a racket's edge or a line seen through a moving net", () => {
    const streak = (y: number) => picture([{ x: 100, y, side: 2, wide: 30 }]);
    expect(movingSpots(streak(10), streak(40), streak(70), WIDTH, HEIGHT)).toEqual([]);
  });

  it("gives up on a frame where the whole picture changed: a bumped camera or a cut is not a shuttle", () => {
    const flash = new Uint8Array(WIDTH * HEIGHT);
    for (let i = 0; i < flash.length; i += 3) flash[i] = 255;
    expect(movingSpots(picture([], 0), flash, picture([], 0), WIDTH, HEIGHT)).toEqual([]);
  });
});

describe("offPeople", () => {
  const body: Person = { x: 100, y: 100, width: 40, height: 100, slot: 0 };

  it("drops spots on a person and just around them: arms, racket and shoes move and are bright too", () => {
    const spots: Spot[] = [
      { x: 120, y: 150 }, // on the body
      { x: 95, y: 150 }, // an arm reaching out of the box
      { x: 120, y: 85 }, // a racket above the head
      { x: 200, y: 50 }, // in the air, well away
    ];
    expect(offPeople(spots, [body])).toEqual([{ x: 200, y: 50 }]);
  });
});

describe("peopleAround", () => {
  const at = (x: number): Person => ({ x, y: 100, width: 40, height: 100, slot: 0 });
  const samples: PeopleSample[] = [
    { time: 0.1, people: [at(100)] },
    { time: 0.3, people: [at(140)] },
    { time: 0.5, people: [at(180)] },
  ];

  it("answers where people were just before and just after a moment: between two samples they are somewhere in between", () => {
    expect(peopleAround(samples, 0.35).map((person) => person.x)).toEqual([140, 180]);
  });

  it("answers the nearest sample before the first one and after the last", () => {
    expect(peopleAround(samples, 0).map((person) => person.x)).toEqual([100, 140]);
    expect(peopleAround(samples, 9).map((person) => person.x)).toEqual([180]);
    expect(peopleAround([], 1)).toEqual([]);
  });
});

/** Sightings of something flying in a straight line, thirty times a second. */
function flight(from: Spot, to: Spot, start: number, count: number): Sighting[] {
  return Array.from({ length: count }, (_, k) => ({
    time: start + k / 30,
    x: from.x + ((to.x - from.x) * k) / (count - 1),
    y: from.y + ((to.y - from.y) * k) / (count - 1),
  }));
}

const asFrames = (sightings: Sighting[]) => sightings.map(({ time, x, y }) => ({ time, spots: [{ x, y }] }));

function linkTracklets(frames: { time: number; spots: Spot[] }[], width: number): Sighting[][] {
  const linker = flightLinker(width);
  for (const frame of frames) linker.add(frame.time, frame.spots);
  return linker.flights();
}

describe("flightLinker", () => {
  it("strings the sightings of one steady flight together", () => {
    const seen = flight({ x: 100, y: 200 }, { x: 300, y: 120 }, 1, 12);
    expect(linkTracklets(asFrames(seen), 640)).toEqual([seen]);
  });

  it("keeps a flight in one piece when a frame or two missed it, and ends it after a longer gap", () => {
    const seen = flight({ x: 100, y: 200 }, { x: 320, y: 112 }, 1, 12);
    const short = seen.filter((_, k) => k !== 5 && k !== 6);
    expect(linkTracklets(asFrames(short), 640)).toEqual([short]);

    const long = seen.filter((_, k) => k < 4 || k > 9);
    expect(linkTracklets(asFrames(long), 640)).toEqual([]); // 4 + 2 sightings: neither piece is a flight on its own
  });

  it("makes nothing of flicker: spots that turn up here and there are not a flight", () => {
    const places = [
      [50, 300],
      [600, 20],
      [300, 180],
      [20, 40],
      [500, 330],
      [250, 30],
      [90, 150],
      [610, 200],
    ];
    const frames = places.map(([x, y], k) => ({ time: k / 30, spots: [{ x, y }] }));
    expect(linkTracklets(frames, 640)).toEqual([]);
  });

  it("makes nothing of something that shimmers on the spot: a flight goes somewhere", () => {
    const frames = Array.from({ length: 10 }, (_, k) => ({ time: k / 30, spots: [{ x: 300 + (k % 2), y: 100 }] }));
    expect(linkTracklets(frames, 640)).toEqual([]);
  });

  it("follows two things at once without mixing them up", () => {
    const one = flight({ x: 100, y: 100 }, { x: 320, y: 100 }, 0, 12);
    const other = flight({ x: 500, y: 300 }, { x: 500, y: 190 }, 0, 12);
    const frames = one.map((sighting, k) => ({ time: sighting.time, spots: [sighting, other[k]].map(({ x, y }) => ({ x, y })) }));
    const tracklets = linkTracklets(frames, 640);
    expect(tracklets).toHaveLength(2);
    expect(tracklets).toContainEqual(one);
    expect(tracklets).toContainEqual(other);
  });

  it("makes nothing of frames full of moving things: fifty at once is another court or a crowd, not a shuttle", () => {
    const many = Array.from({ length: 50 }, (_, n) => flight({ x: 10 + n * 12, y: 300 }, { x: 10 + n * 12, y: 100 }, 0, 12));
    const frames = many[0].map((first, k) => ({ time: first.time, spots: many.map((one) => ({ x: one[k].x, y: one[k].y })) }));
    expect(linkTracklets(frames, 640)).toEqual([]);
    // The same things a few at a time are flights: it is the number at once that rules them out.
    expect(linkTracklets(asFrames(many[0]), 640)).toEqual([many[0]]);
  });

  it("hands over a flight as soon as it is lost, and one still in the air when asked", () => {
    const linker = flightLinker(640);
    const first = flight({ x: 100, y: 200 }, { x: 300, y: 120 }, 1, 12);
    const second = flight({ x: 400, y: 100 }, { x: 250, y: 220 }, 2, 6);
    for (const { time, x, y } of [...first, ...second]) linker.add(time, [{ x, y }]);
    expect(linker.flights()).toEqual([first, second]);
  });
});

/** A grey picture as the RGBA bytes a canvas gives. */
function rgba(pixels: Uint8Array): Uint8ClampedArray {
  const bytes = new Uint8ClampedArray(pixels.length * 4).fill(255);
  pixels.forEach((value, k) => bytes.fill(value, k * 4, k * 4 + 3));
  return bytes;
}

describe("flightReader", () => {
  /** A shuttle that moves 10 px a frame, as the frames of a clip. */
  const shown = (frame: number) => rgba(picture([{ x: 100 + frame * 10, y: 50 + frame * 4 }]));

  it("reads a flight out of the frames of a clip, each sighting at the moment its own frame was shown", () => {
    const reader = flightReader(WIDTH, HEIGHT, []);
    for (let frame = 0; frame < 9; frame += 1) reader.add(3 + frame / 30, shown(frame));
    // The first and the last frame have no neighbour on one side, so the shuttle is known in the seven between.
    expect(reader.flights()).toEqual([
      Array.from({ length: 7 }, (_, k) => ({ time: 3 + (k + 1) / 30, x: 110.5 + k * 10, y: 54.5 + k * 4 })),
    ]);
  });

  it("does not compare frames across a hole in the clip: what changed in a third of a second is not what moved", () => {
    const reader = flightReader(WIDTH, HEIGHT, []);
    for (let frame = 0; frame < 7; frame += 1) reader.add(frame / 30, shown(frame));
    for (let frame = 7; frame < 14; frame += 1) reader.add(0.3 + frame / 30, shown(frame));
    // Seven frames on each side of the hole: five sightings each, none made from frames on both sides.
    expect(reader.flights().map((seen) => seen.map((sighting) => Math.round(sighting.time * 30)))).toEqual([
      [1, 2, 3, 4, 5],
      [17, 18, 19, 20, 21],
    ]);
  });

  it("leaves out what moves on a person: a racket is small, white and fast too", () => {
    const person: Person = { x: 80, y: 20, width: 140, height: 120, slot: 0 };
    const reader = flightReader(WIDTH, HEIGHT, [{ time: 3, people: [person] }]);
    for (let frame = 0; frame < 9; frame += 1) reader.add(3 + frame / 30, shown(frame));
    expect(reader.flights()).toEqual([]);
  });
});

/*
 * A doubles court in a 640 × 360 picture, filmed from behind the near baseline: the near pair is
 * large and low in the picture, the far pair small and higher up.
 */
const NEAR_LEFT: Person = { x: 200, y: 180, width: 50, height: 130, slot: 0 };
const NEAR_RIGHT: Person = { x: 380, y: 190, width: 50, height: 130, slot: 1 };
const FAR_LEFT: Person = { x: 270, y: 70, width: 22, height: 50, slot: 2 };
const FAR_RIGHT: Person = { x: 350, y: 72, width: 22, height: 50, slot: 3 };
const WATCHER: Person = { x: 560, y: 60, width: 22, height: 50, slot: null };
const PEOPLE = [NEAR_LEFT, NEAR_RIGHT, FAR_LEFT, FAR_RIGHT, WATCHER];
const STILL: PeopleSample[] = Array.from({ length: 30 }, (_, k) => ({ time: k * 0.2, people: PEOPLE }));

describe("findShots", () => {
  it("reads a flight from one player to a player across the net as a shot between those two", () => {
    const seen = flight({ x: 262, y: 80 }, { x: 255, y: 185 }, 2, 14);
    expect(findShots([seen], STILL, "DOUBLES")).toEqual([{ start: 2, end: seen[13].time, from: 2, to: 0 }]);
  });

  it("leaves out a flight first seen in mid-air: who hit it would be a guess", () => {
    const seen = flight({ x: 320, y: 10 }, { x: 255, y: 185 }, 2, 14);
    expect(findShots([seen], STILL, "DOUBLES")).toEqual([]);
  });

  it("leaves out a flight lost in mid-air: where it went would be a guess", () => {
    const seen = flight({ x: 262, y: 80 }, { x: 150, y: 20 }, 2, 14);
    expect(findShots([seen], STILL, "DOUBLES")).toEqual([]);
  });

  it("leaves out a flight that seems to stay on one side: seen from behind, a high shuttle only looks close to the far pair", () => {
    const seen = flight({ x: 295, y: 78 }, { x: 345, y: 76 }, 2, 8);
    expect(findShots([seen], STILL, "DOUBLES")).toEqual([]);
  });

  it("leaves out a racket swing: something that never leaves one player is not a flight", () => {
    // Seen from behind, a far player often stands right above a near player's shoulder in the picture.
    const behind: Person = { x: 180, y: 125, width: 22, height: 50, slot: 2 };
    const people = [{ time: 2, people: [NEAR_LEFT, behind] }];
    const swing = flight({ x: 190, y: 176 }, { x: 262, y: 172 }, 2, 8);
    expect(findShots([swing], people, "DOUBLES")).toEqual([]);
  });

  it("never names someone beside the court as the hitter", () => {
    const seen = flight({ x: 552, y: 70 }, { x: 435, y: 200 }, 2, 14);
    expect(findShots([seen], STILL, "DOUBLES")).toEqual([]);
  });

  it("is not thrown off by someone who is not playing and stands nearer than the hitter: a line judge, a coach", () => {
    // The flight starts inside the judge's box and 8 px from the far left player's.
    const judge: Person = { x: 250, y: 68, width: 22, height: 50, slot: null };
    const people = [{ time: 2, people: [...PEOPLE, judge] }];
    const seen = flight({ x: 262, y: 80 }, { x: 255, y: 185 }, 2, 14);
    expect(findShots([seen], people, "DOUBLES")).toEqual([{ start: 2, end: seen[13].time, from: 2, to: 0 }]);
  });

  it("leaves out a flight longer in the air than any shot: two shots read as one", () => {
    const seen = flight({ x: 262, y: 80 }, { x: 255, y: 185 }, 1, 100);
    expect(findShots([seen], STILL, "DOUBLES")).toEqual([]);
  });

  it("keeps one shot when two trails cover the same moment: there is one shuttle", () => {
    const real = flight({ x: 262, y: 80 }, { x: 255, y: 185 }, 2, 14);
    const ghost = flight({ x: 377, y: 85 }, { x: 436, y: 200 }, 2.1, 8);
    expect(findShots([ghost, real], STILL, "DOUBLES")).toEqual([{ start: 2, end: real[13].time, from: 2, to: 0 }]);
  });

  it("keeps one shot when a thin trail lasts through a short, dense flight: the trail is longer but the flight is the shuttle", () => {
    const real = flight({ x: 262, y: 80 }, { x: 255, y: 185 }, 2, 14);
    // Seen every tenth of a second from 1.9 s to 3.1 s, from the far right player to the near right one.
    const trail = Array.from({ length: 13 }, (_, k) => ({ time: 1.9 + k / 10, x: 377 + (k * 59) / 12, y: 85 + (k * 115) / 12 }));
    expect(findShots([trail, real], STILL, "DOUBLES")).toEqual([{ start: 2, end: real[13].time, from: 2, to: 0 }]);
  });

  it("takes the player whose box is nearer in the picture when two are within reach", () => {
    // Ends 28 px under the far player and 41 px from the near one, who is so much larger that for their size they are nearer.
    const seen = flight({ x: 295, y: 90 }, { x: 372, y: 150 }, 2, 10);
    expect(findShots([seen], STILL, "DOUBLES")).toEqual([]); // far to far: not a shot, and above all not one to the near player
  });

  it("keeps a long flight that stays close to the player it arrives at: a swing is over in a moment", () => {
    // The far player stands right above the near player's head in the picture, so the whole flight is near the near player.
    const behind: Person = { x: 215, y: 120, width: 22, height: 50, slot: 2 };
    const people = [{ time: 2, people: [NEAR_LEFT, behind] }];
    const seen = flight({ x: 240, y: 135 }, { x: 262, y: 200 }, 2, 20);
    expect(findShots([seen], people, "DOUBLES")).toEqual([{ start: 2, end: seen[19].time, from: 2, to: 0 }]);
  });

  it("ends a shot when the next one is hit, even if its trail seemed to go on", () => {
    const first = flight({ x: 262, y: 80 }, { x: 255, y: 185 }, 1, 24);
    const second = flight({ x: 435, y: 200 }, { x: 376, y: 85 }, 1.6, 14);
    expect(findShots([first, second], STILL, "DOUBLES").map((shot) => [shot.start, shot.end])).toEqual([
      [1, 1.6],
      [1.6, second[13].time],
    ]);
  });

  it("lists shots in the order they were played", () => {
    const first = flight({ x: 262, y: 80 }, { x: 255, y: 185 }, 1, 14);
    const second = flight({ x: 435, y: 200 }, { x: 376, y: 85 }, 3, 14);
    expect(findShots([second, first], STILL, "DOUBLES").map((shot) => [shot.from, shot.to])).toEqual([
      [2, 0],
      [1, 3],
    ]);
  });
});

describe("shots in the stored record", () => {
  const shots = [
    { start: 1.2345, end: 1.9, from: 2, to: 0 },
    { start: 2.5, end: 3.1, from: 0, to: 3 },
  ];

  it("come back from the record as they went in, to a hundredth of a second", () => {
    expect(unpackShots(packShots(shots))).toEqual([{ start: 1.23, end: 1.9, from: 2, to: 0 }, shots[1]]);
  });

  it("are simply absent for a clip analysed before shots were read", () => {
    expect(unpackShots(undefined)).toBeNull();
  });

  it("come back in the order they were played, whatever order the record holds them in", () => {
    expect(
      unpackShots([
        [5, 6, 0, 2],
        [1, 2, 2, 0],
      ])?.map((shot) => shot.start),
    ).toEqual([1, 5]);
  });

  it("skip entries a newer or broken record might hold instead of drawing nonsense", () => {
    expect(
      unpackShots(
        [
          [1, 2, 0, 9],
          [3, 2, 0, 2],
          [1, 2, 0],
          [1, 2, 0, 2],
        ],
        4,
      ),
    ).toEqual([{ start: 1, end: 2, from: 0, to: 2 }]);
  });
});

describe("shotAt and flightShare", () => {
  const shots = [
    { start: 1, end: 2, from: 2, to: 0 },
    { start: 3, end: 3.5, from: 0, to: 3 },
  ];

  it("names the latest shot hit by the given moment, none before the first", () => {
    expect(shotAt(shots, 0.5)).toBe(-1);
    expect(shotAt(shots, 1.5)).toBe(0);
    expect(shotAt(shots, 2.6)).toBe(0);
    expect(shotAt(shots, 3.2)).toBe(1);
  });

  it("moves the shuttle fast off the racket and slower as it arrives, as a shuttle flies", () => {
    expect(flightShare(shots[0], 1)).toBe(0);
    expect(flightShare(shots[0], 1.5)).toBeGreaterThan(0.5);
    expect(flightShare(shots[0], 2)).toBe(1);
    expect(flightShare(shots[0], 9)).toBe(1);
  });
});
