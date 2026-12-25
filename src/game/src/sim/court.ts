/**
 * Court geometry in metres. x runs across the court, y is up, z runs along it; the net stands at z = 0.
 * An `End` is the half of the court a player stands on: +1 for z > 0, -1 for z < 0.
 */
export type Side = "A" | "B";
export type End = 1 | -1;
export type ServiceCourt = "right" | "left";

export const COURT = {
  halfLength: 6.7,
  halfWidth: 3.05,
  singlesHalfWidth: 2.59,
  netPost: 1.55,
  netCentre: 1.524,
  shortService: 1.98,
} as const;

/** A shuttle that touches a line is in; this covers the width of its base. */
const LINE = 0.02;

export const other = (s: Side): Side => (s === "A" ? "B" : "A");

/** The net sags from 1.55 m at the posts to 1.524 m in the middle. */
export const netHeightAt = (x: number): number =>
  COURT.netCentre + (COURT.netPost - COURT.netCentre) * Math.min(1, Math.abs(x) / COURT.halfWidth);

export const inSinglesCourt = (x: number, z: number, end: End): boolean => {
  const depth = z * end;
  // There is no line under the net: a shuttle that drops on the hitter's own side of it is not in.
  return depth > 0 && depth <= COURT.halfLength + LINE && Math.abs(x) <= COURT.singlesHalfWidth + LINE;
};

/** "right" is the receiver's own right when facing the net. In singles the long service line is the back line. */
export const inServiceCourt = (x: number, z: number, receiverEnd: End, court: ServiceCourt): boolean => {
  const depth = z * receiverEnd;
  const across = x * receiverEnd * (court === "right" ? 1 : -1);
  return (
    depth >= COURT.shortService - LINE &&
    depth <= COURT.halfLength + LINE &&
    across >= -LINE &&
    across <= COURT.singlesHalfWidth + LINE
  );
};
