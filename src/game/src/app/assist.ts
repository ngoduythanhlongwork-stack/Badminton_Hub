/**
 * A head start for the person at the keys or the screen. A press made a little before the racket could reach the
 * shuttle is held until it can, so that following the "press now" ring at the speed of a person's reactions gives a
 * clean hit. The computer player does not go through this, and the match itself is unchanged: all that moves is
 * the moment at which it is told about the press.
 */
import type { Side } from "../sim/court";
import type { Action, PlayerInput } from "../sim/player";
import { DT } from "../sim/shuttle";
import { EARLY_PRESS, pressPlan, type World } from "../sim/world";

export function createAssist(side: Side) {
  /** The press being held, and the match time after which it is too old to mean anything. */
  let held: { action: Action; until: number } | null = null;
  return {
    /** Forgets a held press: for a new match, and for a match that is paused and taken up again. */
    reset() {
      held = null;
    },
    /** Called once for every step of the match with what the player is doing; gives back what to tell the match. */
    apply(w: World, raw: PlayerInput): PlayerInput {
      if (raw.action) held = { action: raw.action, until: w.time + EARLY_PRESS };
      if (!held) return raw;
      const quiet: PlayerInput = { ...raw, action: null };
      const give = (): PlayerInput => {
        const action = held!.action;
        held = null;
        return { ...raw, action };
      };
      const left = held.until - w.time;

      if (w.phase === "serve") {
        // The server's press is the serve. The receiver's would only become a swing at nothing once the serve is struck.
        if (w.score.server === side) return give();
        held = null;
        return quiet;
      }
      const stroke = w.players[side].stroke;
      // Between points, or with the racket still coming back from the last swing, the match cannot take a press.
      // One made just before it can is kept; an older one is forgotten.
      // (The match frees the racket on the first step at or past the end of the stroke, to the last bit of a sum of
      // steps. A press given one step too soon would be lost, so this waits until there is no doubt.)
      if (w.phase !== "rally" || (stroke && w.time + DT < stroke.endsAt + 1e-9)) {
        // A second tap after the player's own hit is let go: the shuttle is on its way back, and played later it
        // would only be a swing at nothing.
        if (left <= 1e-9 || (w.phase === "rally" && w.lastHitter === side)) held = null;
        return quiet;
      }
      const wait = pressPlan(w, side, held.action, Math.max(0, left));
      // Nothing to wait for: the racket cannot get there in time, and the swing at nothing happens now, when it was asked for.
      return wait === null || wait <= 1e-9 ? give() : quiet;
    },
  };
}
