/*
 * The court in metres, as the analysis sees it (BWF doubles court, 6.1 × 13.4). x runs across the
 * court from the left sideline as the camera sees it; y runs away from the camera, from the near
 * baseline (0) over the net (6.7) to the far baseline (13.4). Players never cross the net, so the
 * side of the net a person stands on says which team they are.
 */

export type Point = { x: number; y: number };

/** Corners in the order the player marks them: near left, near right, far right, far left. */
export type Quad = [Point, Point, Point, Point];

export type Format = "SINGLES" | "DOUBLES";
export type Side = "near" | "far";

export const COURT_WIDTH = 6.1;
export const COURT_LENGTH = 13.4;
export const NET_Y = COURT_LENGTH / 2;

export const COURT_CORNERS: Quad = [
  { x: 0, y: 0 },
  { x: COURT_WIDTH, y: 0 },
  { x: COURT_WIDTH, y: COURT_LENGTH },
  { x: 0, y: COURT_LENGTH },
];

/** Player slots: the near side first, each side left to right as the camera sees it when tracking starts. */
export function playersPerSide(format: Format): 1 | 2 {
  return format === "DOUBLES" ? 2 : 1;
}

export function playerCount(format: Format): 2 | 4 {
  return format === "DOUBLES" ? 4 : 2;
}

export function sideOfSlot(slot: number, format: Format): Side {
  return slot < playersPerSide(format) ? "near" : "far";
}

/** Metres from the net, whichever side the point is on. */
export function depthFromNet(point: Point): number {
  return Math.abs(point.y - NET_Y);
}

/**
 * Whether the point is in the left half of the court as the camera and the court drawing show it.
 * Left and right mean this everywhere, for both sides of the net: a far player's own left is the
 * picture's right, and two meanings on one screen contradicted each other.
 */
export function onPictureLeft(point: Point): boolean {
  return point.x < COURT_WIDTH / 2;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
