import { COURT, type End, type ServiceCourt } from "./court";
import { BOUNDS, type Action, type Family, type Grade, type Hand } from "./player";
import { gauss, type Rng } from "./rng";
import { SHOTS, type ShotType } from "./shots";
import { DT } from "./shuttle";
import { clamp, dist, lerp, type Vec3 } from "./vec";

/** Where each kind of stroke wants to meet the shuttle, relative to the feet. */
const SWEET: Record<Family, { right: number; forward: number; height: number }> = {
  overhead: { right: 0.25, forward: 0.2, height: 2.45 },
  side: { right: 0.75, forward: 0.35, height: 1.3 },
  under: { right: 0.45, forward: 0.75, height: 0.55 },
};

/** How far from that point the racket can still get to the shuttle. */
export const REACH: Record<Family, number> = { overhead: 0.9, side: 1.0, under: 1.15 };
/** Without a jump nobody reaches higher than this. */
export const MAX_CONTACT_HEIGHT = 3.05;
/**
 * A smash at a shuttle that is still high is played in the air; nobody asks for it, the player jumps by themselves.
 * `from` is how high the shuttle must be when the racket comes through. The jump raises the stroke's best point,
 * and the highest the racket can reach, by `lift`, so the shuttle is taken earlier and struck more steeply, with
 * `pace` times the speed. Coming down costs `lock` seconds before the feet can move. In the air the best point is
 * not one height but a band `band` metres tall above the raised one: taking the shuttle earlier, and so higher, is
 * as good as waiting for it.
 */
export const JUMP = { from: 2.7, lift: 0.3, lock: 0.18, pace: 1.06, band: 0.35 } as const;

/** How far off the floor a stroke is played: 0 for all but a smash at a shuttle still `JUMP.from` up or higher. */
export const liftFor = (action: Action, meetHeight: number): number => (action === "smash" && meetHeight >= JUMP.from ? JUMP.lift : 0);
/**
 * What a mistimed shot keeps of its pace, for a `roll` from 0 to 1. A hard or a high shot comes off the frame with
 * up to a fifth less. A soft one is solved to creep over the tape and has no pace to lose: with a fifth less,
 * nearly every second one went into the net (measured, 46 %; the other buttons lose one in twenty). It comes off a
 * little short or a little long instead, and is punished by where it lands.
 */
export const mishitPace = (soft: boolean, roll: number): number => (soft ? 0.92 + 0.14 * roll : 0.8 + 0.22 * roll);
/** Timing windows in seconds, and how close the shuttle must pass at its nearest. */
export const GRADE_WINDOW = { perfect: 0.05, good: 0.12 } as const;
export const GRADE_DISTANCE = { perfect: 0.35, good: 0.7 } as const;
/** Standard deviation of the landing point in metres, before the shot's own factor. */
export const SPREAD: Record<Grade, number> = { perfect: 0.08, good: 0.22, early: 0.7, late: 0.7, miss: 0 };
/**
 * Good and perfect shots are aimed at least this far inside the lines, and never closer than about two standard
 * deviations of their own spread: a shot the game called "Tốt" should land out only once in a long while.
 */
const LINE_MARGIN = 0.4;
const MARGIN_IN_SIGMAS = 2.2;

/**
 * A drive dug out from under the tape. `from`, `mid` and `steep` are how steeply it has to climb to the tape (metres
 * up for each metre along): below `from` it is an ordinary drive, at `mid` it is sent to `midDepth` past the net,
 * from `steep` up to `steepDepth`, which is hardly more than a push over the net.
 */
const DIG = { from: 0.45, mid: 1.15, steep: 3, midDepth: 3, steepDepth: 1.2 } as const;
/**
 * The longest a drive is sent, from racket to floor, in metres. Further than this it cannot stay flat at any pace a
 * drive has, so from the back of the court it comes down shorter than from the middle.
 */
const DRIVE_RUN = 10.8;

export const familyFor = (height: number): Family => (height >= 1.85 ? "overhead" : height >= 0.95 ? "side" : "under");

/** Forehand when the shuttle is on the racket side (everyone is right-handed), backhand otherwise. */
export const handFor = (pos: Vec3, end: End, shuttle: Vec3): Hand => ((shuttle.x - pos.x) * end >= -0.15 ? "fore" : "back");

/**
 * A shuttle that has come down past the head to shoulder or hip height just behind the body is taken there, late and
 * beside the body: the side stroke's best point slides back with it, as far as this many metres behind the feet.
 * Without that there was a gap no racket covered: too low for the overhead stroke, too far back for the side one.
 */
const SIDE_BEHIND = 0.3;

/** Is a shuttle met at `meet` one that a side stroke takes behind the feet? Such a stroke is a save: never "Chuẩn". */
export const takenBehind = (pos: Vec3, end: End, family: Family, meet: Vec3): boolean => family === "side" && (pos.z - meet.z) * end < 0;

/**
 * The stroke's best point. `meet` is where the shuttle is met, when that is known. It moves the point in two cases:
 * in a jump the point follows the shuttle up through `JUMP.band`, and a side stroke follows it back behind the body
 * as far as `SIDE_BEHIND`.
 */
export function idealPoint(pos: Vec3, end: End, family: Family, hand: Hand, lift = 0, meet?: Vec3): Vec3 {
  const o = SWEET[family];
  const right = hand === "fore" ? o.right : -o.right * 0.8;
  const height = o.height + lift;
  // In front of the feet the point stays where it is, so the timing of an ordinary side stroke is judged as before.
  const forward = meet && takenBehind(pos, end, family, meet) ? Math.max(-SIDE_BEHIND, (pos.z - meet.z) * end) : o.forward;
  return { x: pos.x + right * end, y: meet && lift > 0 ? clamp(meet.y, height, height + JUMP.band) : height, z: pos.z - forward * end };
}

/**
 * A low shuttle that is out of reach can still be saved by throwing the body at it. `far` is the most the feet
 * travel. The racket then meets the shuttle `meetAt` from the stroke's best point: near enough for "Tốt", too far for
 * "Chuẩn", which stays the reward for getting there on one's feet. `lock` is how long the player is down afterwards
 * before the feet can move, and `slide` the speed the body is still carrying as it lands.
 */
export const DIVE = { far: 1.5, meetAt: 0.6, lock: 0.6, slide: 2.2 } as const;

/**
 * Where the feet must get to for a dive from `pos` to reach the shuttle at `meet`, and how far that is. Null when
 * there is no dive to make: the shuttle is not a low one, an ordinary stroke reaches it, or it is too far even so.
 */
export function diveTo(pos: Vec3, end: End, meet: Vec3): { x: number; z: number; far: number } | null {
  if (familyFor(meet.y) !== "under" || meet.y < 0.05) return null;
  const hand = handFor(pos, end, meet);
  const ideal = idealPoint(pos, end, "under", hand);
  if (dist(meet, ideal) <= REACH.under) return null;
  const dx = meet.x - ideal.x;
  const dz = meet.z - ideal.z;
  // Out of reach, and never more than half a metre above or below the best point: the gap is mostly along the floor.
  const flat = Math.hypot(dx, dz);
  const dy = meet.y - ideal.y;
  const far = flat - Math.sqrt(Math.max(0, DIVE.meetAt * DIVE.meetAt - dy * dy));
  if (far > DIVE.far) return null;
  // Nobody dives under the net or into the next court.
  const x = clamp(pos.x + (dx / flat) * far, -BOUNDS.maxAcross, BOUNDS.maxAcross);
  const z = clamp((pos.z + (dz / flat) * far) * end, BOUNDS.minDepth, BOUNDS.maxDepth) * end;
  if (dist(meet, idealPoint({ x, y: 0, z }, end, "under", hand)) > REACH.under) return null;
  return { x, z, far: Math.hypot(x - pos.x, z - pos.z) };
}

export interface Judgement {
  grade: Grade;
  /** Seconds; negative when the racket came through before the shuttle's best moment. */
  timingError: number;
  closest: number;
}

/**
 * The racket meets the shuttle wherever it is when the racket comes through, if that is within reach and no higher
 * than `top`. The grade says how far that moment was from the shuttle's best one: its closest pass to the ideal point.
 */
export function judgeContact(ideal: Vec3, reach: number, shuttleNow: Vec3, hitAt: number, pathAt: (t: number) => Vec3, top: number = MAX_CONTACT_HEIGHT): Judgement {
  if (dist(shuttleNow, ideal) > reach || shuttleNow.y > top || shuttleNow.y < 0.05) {
    return { grade: "miss", timingError: 0, closest: dist(shuttleNow, ideal) };
  }
  let best = hitAt;
  let closest = Infinity;
  for (let t = hitAt - 0.25; t <= hitAt + 0.25; t += DT) {
    const d = dist(pathAt(t), ideal);
    if (d < closest) {
      closest = d;
      best = t;
    }
  }
  const timingError = hitAt - best;
  const off = Math.abs(timingError);
  let grade: Grade;
  if (off <= GRADE_WINDOW.perfect + 1e-6 && closest <= GRADE_DISTANCE.perfect) grade = "perfect";
  else if (off <= GRADE_WINDOW.good + 1e-6 && closest <= GRADE_DISTANCE.good) grade = "good";
  else grade = timingError < 0 ? "early" : "late";
  return { grade, timingError, closest };
}

/**
 * A button always gives its own kind of shot: high and deep, soft and short, flat and quick, or hard. Within its
 * kind the shot follows how high, and how near the net, the shuttle is met. Nothing but the clear button lobs: a
 * smash asked for at a shuttle too low to hit downwards is a flat drive, and a drive from the floor is the
 * flattest shot that still gets over.
 */
export function resolveShot(action: Action, contactHeight: number, distToNet: number): ShotType {
  switch (action) {
    case "clear":
      return contactHeight >= 1.7 ? "clear" : "lift";
    case "drop":
      return contactHeight < 1.7 && distToNet <= 2.2 ? "net" : "drop";
    case "smash":
      return contactHeight >= 2.0 ? "smash" : "drive";
    case "drive":
      return "drive";
  }
}

/** Where the shot is meant to land: the shot's own depth, moved by the held direction, blurred by the grade. */
export function shotTarget(
  shot: ShotType,
  hitterEnd: End,
  contact: Vec3,
  aim: { right: number; forward: number },
  grade: Grade,
  rng: Rng,
  serveTo?: ServiceCourt,
): Vec3 {
  const p = SHOTS[shot];
  const clean = grade === "perfect" || grade === "good";
  const sigma = SPREAD[grade] * p.spread;
  const margin = clean ? Math.max(LINE_MARGIN, MARGIN_IN_SIGMAS * sigma) : LINE_MARGIN;
  const maxX = COURT.singlesHalfWidth - margin;
  let depth = p.depth + clamp(aim.forward, -1, 1) * p.depthAim;
  if (shot === "drive") {
    // Dug out from under the tape close to the net, a drive cannot be flat and deep at once: it has to climb
    // steeply to get over, and sent deep it would come down like a lob. It is pushed to mid-court instead, and
    // from right under the net only just over it; the held direction counts for less the more it has to climb.
    const climb = (COURT.netCentre + 0.1 - contact.y) / Math.max(0.15, Math.abs(contact.z));
    const ramp = (lo: number, hi: number) => clamp((climb - lo) / (hi - lo), 0, 1);
    depth = climb > DIG.mid ? lerp(DIG.midDepth, DIG.steepDepth, ramp(DIG.mid, DIG.steep)) : lerp(depth, DIG.midDepth, ramp(DIG.from, DIG.mid));
  }
  let x: number;
  if (serveTo) {
    // The receiver's court, seen from above: their right is on the +x side when they stand on z > 0.
    const sign = -hitterEnd * (serveTo === "right" ? 1 : -1);
    const across = clamp(1.3 + clamp(aim.right, -1, 1) * hitterEnd * sign * 0.75, 0.45, maxX);
    x = sign * across;
    // A serve has a front line as well as a back one.
    depth = Math.max(depth, COURT.shortService + Math.max(0.25, MARGIN_IN_SIGMAS * sigma));
  } else if (Math.abs(aim.right) > 0.3) {
    x = clamp(aim.right, -1, 1) * hitterEnd * maxX;
  } else {
    x = clamp(contact.x * 0.6, -maxX, maxX);
  }
  if (clean) depth = Math.min(depth, COURT.halfLength - margin);
  else depth *= 0.8;
  x += gauss(rng) * sigma;
  depth += gauss(rng) * sigma;
  // After the scatter, so that no drive is asked to carry further than a flat one can.
  if (shot === "drive") depth = Math.min(depth, Math.sqrt(Math.max(0, DRIVE_RUN ** 2 - (x - contact.x) ** 2)) - Math.abs(contact.z));
  // However badly it is struck, a shot is meant for the other side of the net.
  depth = Math.max(0.3, depth);
  return { x, y: 0, z: -hitterEnd * depth };
}
