import type { End } from "../../sim/court";
import type { Player } from "../../sim/player";
import { racketHeadAt, restPoint, strokeProgress, swingTarget } from "../../sim/swing";
import { add, clamp, len, lerp, lerp3, scale, sub, type Vec3 } from "../../sim/vec";
import type { World } from "../../sim/world";
import { createGait, stepGait, type FootName, type Gait } from "./gait";
import { solveLimb } from "./ik";

/** A character's proportions, in metres. Everything a pose needs to know about a body. */
export interface Build {
  thigh: number;
  shin: number;
  /** Half the width of the pelvis, hip joint to centre. */
  hipHalf: number;
  /** Pelvis to the line of the shoulders. */
  torso: number;
  shoulderHalf: number;
  upperArm: number;
  forearm: number;
  /** Shoulder line to the centre of the head. */
  neck: number;
  /** Grip to the centre of the racket head. */
  racket: number;
  /** Half the distance between the feet when standing ready. */
  stance: number;
  /** How the character takes a point: a jump with a fist, or a nod. */
  cheer: "jump" | "nod";
}

export type Mood = "play" | "won" | "lost";
export type Face = "neutral" | "effort" | "joy" | "down";
type Pair = Record<FootName, Vec3>;

/** Where every joint is, in world space, for one frame. The rig only has to put shapes between these points. */
export interface Pose {
  pelvis: Vec3;
  chest: Vec3;
  head: Vec3;
  shoulder: Pair;
  elbow: Pair;
  hand: Pair;
  hip: Pair;
  knee: Pair;
  foot: Pair;
  footPlanted: Record<FootName, boolean>;
  /** Centre of the racket head as drawn. The racket runs from the right hand to here. */
  racketHead: Vec3;
  /** The body's own right and forward on the floor (forward points at the net), and the twisted shoulder line. */
  right: Vec3;
  forward: Vec3;
  shoulderLine: Vec3;
  /** What the eyes are on. */
  look: Vec3;
  face: Face;
  /** The eyes are shut for a moment. */
  blink: boolean;
  /** How far the chest is filled, as a share of its size: a slow rise and fall, quicker after a long rally. */
  breath: number;
}

export interface Animator {
  build: Build;
  gait: Gait;
  /** Smoothed lean of the trunk, as a floor vector. */
  lean: { x: number; z: number };
  /** Smoothed turn of the shoulders about the spine, in radians; negative brings the free shoulder forward. */
  twist: number;
  mood: Mood;
  moodSince: number;
  /** How much of the waiting bounce is in the body, 0 to 1: it comes in and goes out over a few frames. */
  ready: number;
  /** Whether the feet were off the floor at the last frame, and when they last came down. */
  inAir: boolean;
  landedAt: number;
}

export const createAnimator = (build: Build): Animator => ({
  build,
  gait: createGait(),
  lean: { x: 0, z: 0 },
  twist: 0,
  mood: "play",
  moodSince: 0,
  ready: 0,
  inAir: false,
  landedAt: -10,
});

export function setMood(a: Animator, mood: Mood, now: number): void {
  if (a.mood === mood) return;
  a.mood = mood;
  a.moodSince = now;
}

const UP: Vec3 = { x: 0, y: 1, z: 0 };
const smooth = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
const unit = (a: Vec3, fallback: Vec3): Vec3 => {
  const l = len(a);
  return l > 1e-6 ? scale(a, 1 / l) : fallback;
};
/** `a` plus the given amounts along three axes. */
const along = (a: Vec3, r: Vec3, kr: number, u: number, f: Vec3, kf: number): Vec3 => ({
  x: a.x + r.x * kr + f.x * kf,
  y: a.y + u,
  z: a.z + r.z * kr + f.z * kf,
});

/** How bent the knees are when standing ready: the pelvis sits at this share of the full leg length. */
const READY = 0.9;
/** The arm is never asked to lock quite straight. */
const ARM_USE = 0.96;
/** Nor to fold right up: the racket hand stays at least this share of the arm's length from the shoulder. */
const GRIP_ROOM = 0.6;

/** A point reached by going from `a` towards `b` and on to `c`: a curve that leaves `a` and arrives at `c` gently. */
const through = (a: Vec3, b: Vec3, c: Vec3, t: number): Vec3 => lerp3(lerp3(a, b, t), lerp3(b, c, t), t);

/**
 * Advances a character by one frame and returns its pose. `ahead` is how far past the match's last step the
 * picture is drawn, in seconds: the player is drawn where they will be by then, so that their movement is even
 * when the screen does not show frames in step with the simulation.
 *
 * The racket head comes from the simulation (`racketHeadAt`) and the body is arranged around it: if the arm cannot
 * get the racket there from where the player stands, the body lunges, crouches or jumps by exactly the shortfall.
 * The feet come from the gait and stay where they were planted.
 */
export function stepAnimator(a: Animator, at: Player, end: End, w: World, dt: number, ahead = 0, still = false): Pose {
  const b = a.build;
  const now = w.time + ahead;
  const p: Player = ahead > 0 ? { ...at, pos: { x: at.pos.x + at.vel.x * ahead, y: at.pos.y, z: at.pos.z + at.vel.z * ahead } } : at;
  const leg = b.thigh + b.shin;
  const right: Vec3 = { x: end, y: 0, z: 0 };
  const forward: Vec3 = { x: 0, y: 0, z: -end };

  const s = p.stroke;
  const simHead = racketHeadAt(p, end, now);
  const progress = s ? strokeProgress(s, now) : { windup: 0, recover: 1 };
  // 0 at rest, 1 at contact, back to 0 as the stroke recovers.
  const commit = s ? (now < s.hitAt ? smooth(progress.windup) : 1 - smooth(progress.recover)) : 0;
  const celebrating = a.mood !== "play" && !s;
  const since = now - a.moodSince;
  // A dive: thrown flat as the racket goes out, down on the floor for the first half of the recovery, then up again.
  // A short one is only a deep stretch.
  const dive = s?.dive ? clamp(s.dive.far / 0.9, 0.5, 1) * (now < s.hitAt ? smooth(progress.windup) : 1 - smooth((progress.recover - 0.5) / 0.5)) : 0;

  // --- Trunk, before any reach: where the body would be if the racket were easy to get to.
  const speed = Math.hypot(p.vel.x, p.vel.z);
  const k = 1 - Math.exp(-dt * 12);
  a.lean.x = lerp(a.lean.x, (p.vel.x / 4.6) * 0.16, k);
  a.lean.z = lerp(a.lean.z, (p.vel.z / 4.6) * 0.16, k);
  const split = p.splitUntil > now ? 0.06 : 0;
  const low = s?.family === "under" ? 0.16 * commit : 0;
  const moving = Math.min(1, speed / 3);
  // Waiting for the shuttle a player is never still: light on the feet, up and down a centimetre or two. The
  // bounce is let in and out slowly, so a stroke or a run takes over from it without a jolt.
  const waiting = !s && !celebrating && (w.phase === "rally" || (w.phase === "serve" && w.players[w.score.server] !== at));
  a.ready = dt > 0 ? lerp(a.ready, waiting ? 1 - moving : 0, 1 - Math.exp(-dt * 7)) : a.ready;
  const beat = now * 8.4 + b.torso * 21;
  const bounce = still ? 0 : a.ready * 0.014 * (0.5 + 0.5 * Math.sin(beat));
  // Running, the hips rise and fall with each stride.
  const bob = 0.02 * moving * (1 - a.ready) * Math.abs(Math.sin(now * 9.5));
  // Coming down from a jump the knees give, and straighten again.
  const landing = now - a.landedAt;
  const give = landing >= 0 && landing < 0.4 ? 0.07 * Math.sin(Math.PI * Math.min(1, landing / 0.32)) * Math.exp(-landing * 5) : 0;
  // A smash is played off the floor: up as the racket comes through, down as it follows on.
  const leap =
    s && s.action === "smash" && s.family === "overhead" && !s.dive && !s.serve
      ? 0.2 * (now < s.hitAt ? smooth((progress.windup - 0.3) / 0.7) : 1 - smooth(progress.recover / 0.55))
      : 0;
  let pelvisY = lerp(leg * (READY - split - low) - 0.015 * Math.min(1, speed / 2) + bounce + bob - give + leap, leg * 0.34, dive);
  let slump = 0;
  let cheerHop = 0;
  if (celebrating) {
    const ease = smooth(since / 0.25);
    if (a.mood === "won" && b.cheer === "jump") cheerHop = since < 1.4 ? 0.28 * Math.abs(Math.sin(since * 7)) * ease : 0;
    if (a.mood === "won" && b.cheer === "nod") pelvisY = leg * lerp(READY, 0.97, ease);
    if (a.mood === "lost") {
      slump = 0.22 * ease;
      pelvisY = leg * lerp(READY, 0.94, ease);
    }
  }

  // Wind the shoulders back, then through the shot.
  const handSide = s ? (s.hand === "fore" ? 1 : -1) : 0;
  // Before a serve the shuttle is in the server's free hand, and the server stands side-on behind it.
  const holding = w.shuttle.state === "held" && w.players[w.score.server] === at;
  // Running, the shoulders turn a little against the stride.
  const stride = Math.sin(now * 9.5);
  const wantTwist = holding
    ? -0.5
    : s
      ? handSide * (now < s.hitAt ? -0.55 * Math.sin(Math.PI * Math.min(1, progress.windup / 0.9)) : 0.45 * (1 - progress.recover))
      : 0.09 * moving * stride;
  // Followed quickly, not jumped to: the shoulders come through the shot over a few frames.
  a.twist = dt > 0 ? lerp(a.twist, wantTwist, 1 - Math.exp(-dt * 30)) : holding ? wantTwist : a.twist;
  const twist = a.twist;
  const shoulderLine: Vec3 = {
    x: right.x * Math.cos(twist) + forward.x * Math.sin(twist),
    y: 0,
    z: right.z * Math.cos(twist) + forward.z * Math.sin(twist),
  };
  const target = s ? swingTarget(p, end, s) : simHead;
  const toward = s ? unit({ x: target.x - p.pos.x, y: 0, z: target.z - p.pos.z }, forward) : forward;
  // Under a high shuttle the back bows away from it first, then the trunk comes over the top of the shot.
  const coil = s && s.family === "overhead" && now < s.hitAt ? Math.sin(Math.PI * Math.min(1, progress.windup / 0.85)) : 0;
  const over = 0.2 * commit - 0.17 * coil;
  let spine = unit(
    {
      x: a.lean.x + toward.x * over + forward.x * slump,
      y: 1,
      z: a.lean.z + toward.z * over + forward.z * slump,
    },
    UP,
  );
  if (dive > 0) {
    // The chest goes out over the floor towards the shuttle, as far as leaves the arm room to swing.
    const flat = Math.hypot(target.x - p.pos.x, target.z - p.pos.z);
    const out = clamp(flat - 0.75, 0, b.torso * 0.96) / b.torso;
    spine = unit(lerp3(spine, { x: toward.x * out, y: Math.sqrt(1 - out * out), z: toward.z * out }, dive), UP);
  }

  let pelvis: Vec3 = { x: p.pos.x, y: pelvisY + cheerHop, z: p.pos.z };
  let chest = add(pelvis, scale(spine, b.torso));

  // --- Reach: move the whole body by whatever the racket arm is short.
  const armReach = (b.upperArm + b.forearm) * ARM_USE + b.racket;
  let hop = cheerHop;
  if (s) {
    // Worked out for the moment of contact, then blended in and out with the stroke.
    const shoulder0 = add(chest, scale(shoulderLine, b.shoulderHalf));
    // A low shuttle is met by bending the knees, down to a deep lunge and no further.
    const lowest = Math.min(0, leg * 0.42 - pelvis.y);
    let shift: Vec3 = { x: 0, y: 0, z: 0 };
    const gap = sub(target, shoulder0);
    const short = len(gap) - armReach;
    if (short > 0) {
      shift = scale(unit(gap, UP), short);
      if (shift.y < lowest) {
        // The knees have given all they can: the feet must make up the rest along the floor.
        shift.y = lowest;
        const dy = target.y - (shoulder0.y + lowest);
        const flatNeed = Math.sqrt(Math.max(0, armReach * armReach - dy * dy));
        const flat = { x: gap.x, y: 0, z: gap.z };
        const over = Math.max(0, len(flat) - flatNeed);
        const dir = unit(flat, forward);
        shift.x = dir.x * over;
        shift.z = dir.z * over;
      }
    }
    pelvis = add(pelvis, scale(shift, commit));
    hop = Math.max(hop, pelvis.y - leg * 0.98);
    chest = add(pelvis, scale(spine, b.torso));
  }

  const shoulder: Pair = {
    R: add(chest, scale(shoulderLine, b.shoulderHalf)),
    L: add(chest, scale(shoulderLine, -b.shoulderHalf)),
  };
  const head = add(chest, scale(unit({ x: spine.x * 0.5 + forward.x * slump, y: 1, z: spine.z * 0.5 + forward.z * slump }, UP), b.neck));

  // --- Racket arm (the right one): the racket continues the line from the shoulder to the racket head.
  let headGoal = simHead;
  if (s && now >= s.hitAt && !s.dive && !s.serve) {
    // After the shuttle has gone the racket carries on the way it was swung, and only then comes back to rest:
    // across the body from above, round in front from the side, up from below. It leaves the point of contact
    // slowly, so at the hit itself the strings are still where the shuttle was.
    const on =
      s.family === "overhead"
        ? along(p.pos, right, -0.32 * handSide, 0.78, forward, 0.42)
        : s.family === "side"
          ? along(p.pos, right, -0.5 * handSide, 1.22, forward, 0.5)
          : along(p.pos, right, 0.22 * handSide, 1.72, forward, 0.4);
    const t = progress.recover;
    headGoal = t < 0.42 ? lerp3(target, on, smooth(t / 0.42)) : through(on, lerp3(on, restPoint(p, end), 0.5), restPoint(p, end), smooth((t - 0.42) / 0.58));
  } else if (!s && !celebrating && !holding) {
    // Between strokes the racket rides with the body: it dips with the bounce and swings a little with the run.
    headGoal = along(simHead, right, 0, bounce * 1.6 - 0.03 * moving, forward, -0.07 * moving * stride);
  }
  if (celebrating && a.mood === "won" && b.cheer === "jump") headGoal = lerp3(simHead, along(shoulder.R, right, 0.1, armReach * 0.92, forward, 0.05), smooth(since / 0.25));
  if (celebrating && a.mood === "lost") headGoal = lerp3(simHead, along(shoulder.R, right, 0.12, -b.upperArm - b.forearm * 0.5, forward, 0.45), smooth(since / 0.3));
  const reachDir = unit(sub(headGoal, shoulder.R), forward);
  const reachLen = len(sub(headGoal, shoulder.R));
  // The grip is one racket's length from the head, wherever the head is. Far out, that puts it on the line from the
  // shoulder; close in (a serve, the ready position) the hand may not fold up against the shoulder, so it drops
  // off that line, down and out to the side, and the racket angles back up to the head.
  const gripLen = Math.max((b.upperArm + b.forearm) * GRIP_ROOM, Math.abs(reachLen - b.racket));
  const gripAlong = reachLen > 1e-6 ? (gripLen * gripLen - b.racket * b.racket + reachLen * reachLen) / (2 * reachLen) : 0;
  const gripOut = Math.sqrt(Math.max(0, gripLen * gripLen - gripAlong * gripAlong));
  const drop: Vec3 = { x: shoulderLine.x * 0.5 - forward.x * 0.3, y: -1, z: shoulderLine.z * 0.5 - forward.z * 0.3 };
  const dropAlong = drop.x * reachDir.x + drop.y * reachDir.y + drop.z * reachDir.z;
  const gripSide = unit(sub(drop, scale(reachDir, dropAlong)), shoulderLine);
  const grip = add(add(shoulder.R, scale(reachDir, gripAlong)), scale(gripSide, gripOut));
  // With the hand dropped beside the body the elbow goes behind it, as when a racket is drawn back; pointing out
  // sideways it would stick up like a wing.
  const tucked = gripOut / gripLen;
  const armR = solveLimb(shoulder.R, grip, b.upperArm, b.forearm, {
    x: shoulderLine.x * (0.8 - 0.6 * tucked) - forward.x * (0.5 + 0.6 * tucked),
    y: -0.6,
    z: shoulderLine.z * (0.8 - 0.6 * tucked) - forward.z * (0.5 + 0.6 * tucked),
  });
  const racketDir = unit(sub(headGoal, armR.end), reachDir);
  const racketHead = add(armR.end, scale(racketDir, b.racket));

  // --- Free arm: out for balance, up at the shuttle under an overhead, a fist for a point.
  const armLen = b.upperArm + b.forearm;
  let free = along(shoulder.L, shoulderLine, -0.1, -armLen * 0.55, forward, armLen * 0.4);
  if (s) {
    const pose =
      s.family === "overhead" && now < s.hitAt
        ? add(shoulder.L, scale(unit(sub(w.shuttle.pos, shoulder.L), UP), armLen * 0.9))
        : along(shoulder.L, shoulderLine, -armLen * 0.6, -armLen * 0.15, forward, -armLen * 0.35);
    free = lerp3(free, pose, commit);
    // Thrown out ahead with the racket, to break the fall.
    if (dive > 0) free = lerp3(free, along(add(shoulder.L, scale(toward, armLen * 0.85)), right, 0, -0.12, forward, 0), dive);
  } else if (speed > 0.4) {
    free = along(free, right, 0, 0.04 * moving, forward, 0.17 * moving * stride);
  }
  if (celebrating && a.mood === "won") {
    // A fist in the air that pumps with each hop, or a fist drawn back to the chest: "yes!".
    const pump = Math.sin(Math.PI * Math.min(1, since / 0.7));
    const fist =
      b.cheer === "jump"
        ? along(shoulder.L, shoulderLine, -0.08, armLen * (0.7 + 0.18 * Math.abs(Math.sin(since * 7))), forward, 0.05)
        : along(shoulder.L, shoulderLine, 0.1, -armLen * (0.3 - 0.22 * pump), forward, armLen * (0.6 - 0.3 * pump));
    free = lerp3(free, fist, smooth(since / 0.25));
  }
  // Beaten: the free hand goes to the hip.
  if (celebrating && a.mood === "lost") free = lerp3(free, along(pelvis, right, -(b.hipHalf + 0.09), 0.06, forward, 0.02), smooth(since / 0.35));
  // Held by the feathers.
  if (holding) free = { x: w.shuttle.pos.x, y: w.shuttle.pos.y + 0.06, z: w.shuttle.pos.z };
  const armL = solveLimb(shoulder.L, free, b.upperArm, b.forearm, {
    x: -shoulderLine.x * 0.8 - forward.x * 0.5,
    y: -0.6,
    z: -shoulderLine.z * 0.8 - forward.z * 0.5,
  });

  // --- Legs: the gait owns the feet; the knees follow.
  const airborne = hop > 0.03 || dive > 0.5;
  // A little inside what the leg can really do, so a foot is lifted a frame before it would be dragged.
  const reachOnFloor = Math.sqrt(Math.max(0.01, (leg * 0.96) ** 2 - Math.min(pelvis.y, leg * 0.94) ** 2));
  stepGait(a.gait, { centre: pelvis, right, stance: b.stance * (1 + 0.5 * commit), hipHalf: b.hipHalf, reach: reachOnFloor, airborne }, dt);
  const hip: Pair = { L: add(pelvis, scale(right, -b.hipHalf)), R: add(pelvis, scale(right, b.hipHalf)) };
  const foot = {} as Pair;
  const knee = {} as Pair;
  for (const f of ["L", "R"] as const) {
    const g = a.gait.feet[f];
    const side = f === "L" ? -1 : 1;
    // In the air the legs trail a little bent under the body; in a leap they scissor, one ahead and one tucked behind.
    const kick = leap / 0.2;
    let goal = airborne
      ? along({ x: g.pos.x, y: Math.max(0, pelvis.y - leg * 0.9), z: g.pos.z }, right, -side * b.stance * 0.45 * kick, side < 0 ? 0 : 0.16 * kick, forward, 0.08 * side - (side < 0 ? -0.24 : 0.3) * kick)
      : g.pos;
    // In a dive the legs trail out behind, one a little higher than the other.
    if (dive > 0) goal = lerp3(goal, along(sub(pelvis, scale(toward, leg * 0.93)), right, side * 0.14, 0.07 + (side > 0 ? 0.1 : 0) - pelvis.y, forward, 0), dive);
    const limb = solveLimb(hip[f], goal, b.thigh, b.shin, { x: forward.x + right.x * side * 0.25, y: 0.1, z: forward.z + right.z * side * 0.25 });
    knee[f] = limb.mid;
    foot[f] = limb.end;
  }

  const face: Face = celebrating ? (a.mood === "won" ? "joy" : "down") : s && commit > 0.3 ? "effort" : "neutral";
  // Eyes on the shuttle, except when it is in the player's own hand: then on the other end of the court.
  // Beaten, the eyes go to the floor and the head shakes once or twice.
  const shake = celebrating && a.mood === "lost" ? 0.5 * Math.sin(since * 6.5) * Math.exp(-Math.max(0, since - 0.4) * 2.2) * smooth(since / 0.4) : 0;
  const look = celebrating && a.mood === "lost" ? along(head, right, shake, -1, forward, 0.8) : holding ? along(head, right, 0, -0.4, forward, 6) : w.shuttle.pos;
  if (a.inAir && !airborne) a.landedAt = now;
  a.inAir = airborne;
  return {
    pelvis,
    chest,
    head,
    shoulder,
    elbow: { L: armL.mid, R: armR.mid },
    hand: { L: armL.end, R: armR.end },
    hip,
    knee,
    foot,
    footPlanted: { L: a.gait.feet.L.planted, R: a.gait.feet.R.planted },
    racketHead,
    right,
    forward,
    shoulderLine,
    look,
    face,
    // Not in step with the other player: each body keeps its own time.
    blink: (now * 0.83 + b.torso * 37) % 3.4 < 0.1,
    breath: still ? 0 : 0.012 * Math.sin(now * 2.6 + b.torso * 20),
  };
}
