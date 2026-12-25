import { other, type Side } from "./court";
import type { PointReason, World } from "./world";

/** How the people watching take a point. The sound and the pupils on the benches are both driven by this. */
export interface Reaction {
  /** Whose point it is: their backers cheer, the others hold their heads. */
  to: Side;
  /** A shot that found the floor, or a mistake by the other player. */
  kind: "winner" | "error";
  /** 0 to 1: how much there is to shout about. Never 0: every point is answered. */
  heat: number;
  /** The point ended the match. */
  final: boolean;
}

/** Rally hits, the serve and its return not counted, that make a rally as exciting as it gets. */
const LONG_RALLY = 10;

/** Reads the match just after a point was given. */
export function reactionTo(w: World, e: { to: Side; reason: PointReason }): Reaction {
  const kind = e.reason === "in" ? "winner" : "error";
  const s = w.score;
  const final = s.winner !== null;
  // A finished game has already been put away: the points are back at nought and the game is in the history.
  const endedGame = final || (s.points.A === 0 && s.points.B === 0 && s.history.length > 0);

  let heat: number;
  if (e.reason === "serviceFault") {
    heat = 0.15;
  } else {
    const rally = Math.min(1, Math.max(0, w.rallyHits - 2) / LONG_RALLY);
    heat = 0.3 + 0.4 * rally;
    if (kind === "winner") heat += w.lastShot === "smash" ? 0.2 : 0.1;
  }
  const mine = s.points[e.to];
  const theirs = s.points[other(e.to)];
  if (!endedGame && Math.min(mine, theirs) >= s.format.points - 3 && Math.abs(mine - theirs) <= 2) heat += 0.15;
  if (endedGame) heat = Math.max(heat, 0.85);
  if (final) heat = 1;
  return { to: e.to, kind, heat: Math.min(1, heat), final };
}
