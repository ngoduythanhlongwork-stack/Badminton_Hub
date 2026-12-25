import type { Side } from "../sim/court";
import type { World, WorldEvent } from "../sim/world";
import type { InputMode } from "../input";
import { GRADE_TEXT, GUIDE, REASON_TEXT, SAVE_TEXT, TEXT } from "./strings";

const el = <K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className: string, text?: string) => {
  const node = doc.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** The controls and a few tips. `tips` is how many of them there is room for. */
export function guideTable(doc: Document, mode: InputMode, tips: number = GUIDE.tips.length): HTMLElement {
  const box = el(doc, "div", "sn-guide");
  const list = el(doc, "dl", "sn-guide-keys");
  for (const [key, what] of GUIDE[mode]) {
    list.append(el(doc, "dt", "", key), el(doc, "dd", "", what));
  }
  box.append(list);
  for (const tip of GUIDE.tips.slice(0, tips)) box.append(el(doc, "p", "sn-guide-tip", tip));
  return box;
}

/** Scoreboard, the timing call-out and the short messages around a point. */
export function createHud(root: HTMLElement, human: Side) {
  const doc = root.ownerDocument;
  const board = el(doc, "div", "sn-board");
  board.setAttribute("role", "status");
  const rows = {} as Record<Side, { row: HTMLElement; serve: HTMLElement; serveNote: HTMLElement; name: HTMLElement; games: HTMLElement; points: HTMLElement }>;
  /** Writes only on a change: the board is a live region, and rewriting it every frame would flood a screen reader. */
  const put = (node: HTMLElement, text: string) => {
    if (node.textContent !== text) node.textContent = text;
  };
  for (const side of [human, human === "A" ? "B" : "A"] as Side[]) {
    const row = el(doc, "div", "sn-board-row");
    const serve = el(doc, "span", "sn-serve-dot");
    serve.setAttribute("aria-hidden", "true");
    const name = el(doc, "span", "sn-board-name");
    // The dot is decoration; this says the same thing in words for anyone who cannot see it.
    const serveNote = el(doc, "span", "sn-sr");
    const games = el(doc, "span", "sn-board-games");
    const points = el(doc, "span", "sn-board-points", "0");
    row.append(serve, name, serveNote, games, points);
    board.append(row);
    rows[side] = { row, serve, serveNote, name, games, points };
  }
  const gameLabel = el(doc, "div", "sn-board-game");
  board.append(gameLabel);

  const callout = el(doc, "div", "sn-callout");
  callout.setAttribute("aria-live", "polite");
  const banner = el(doc, "div", "sn-banner");
  banner.setAttribute("aria-live", "polite");
  const prompt = el(doc, "div", "sn-prompt");
  const guide = el(doc, "div", "sn-guide-wrap");
  guide.hidden = true;
  root.append(board, callout, banner, prompt, guide);

  let names: Record<Side, string> = { A: "", B: "" };
  let calloutUntil = 0;
  let mode: InputMode = "keyboard";
  /** What the board last showed, and the final score of a game just won, held on the board until the next serve. */
  let shown = { points: { A: 0, B: 0 }, game: 1 };
  let held: { points: Record<Side, number>; game: number } | null = null;
  const clearCallout = () => {
    callout.textContent = "";
    callout.className = "sn-callout";
    calloutUntil = 0;
  };

  return {
    setNames(n: Record<Side, string>) {
      names = n;
      for (const side of ["A", "B"] as const) rows[side].name.textContent = n[side];
    },
    setMode(m: InputMode) {
      mode = m;
      if (!guide.hidden) this.showGuide();
    },
    showGuide() {
      // Over the court at the first serve, the box must not hide the opponent: the two tips needed to start.
      guide.replaceChildren(guideTable(doc, mode, 2));
      guide.hidden = false;
    },
    hideGuide() {
      guide.hidden = true;
    },
    /** A new match: nothing from the last one may linger (its clock started again from zero). */
    reset() {
      clearCallout();
      banner.textContent = "";
      held = null;
      shown = { points: { A: 0, B: 0 }, game: 1 };
    },
    update(w: World) {
      const full = w.score.format.gamesToWin > 1;
      // The rules reset the points the moment a game is won. The board keeps the final score up until the next serve.
      if (held && w.phase !== "point" && w.phase !== "over") held = null;
      const points = held ? held.points : w.score.points;
      const game = held ? held.game : w.score.gameNumber;
      for (const side of ["A", "B"] as const) {
        const r = rows[side];
        const serving = w.score.server === side && w.phase !== "over" && !held;
        put(r.points, String(points[side]));
        put(r.games, full ? String(w.score.games[side]) : "");
        put(r.serveNote, serving ? TEXT.serving : "");
        r.row.classList.toggle("is-serving", serving);
      }
      if (!held) shown = { points: { ...w.score.points }, game: w.score.gameNumber };
      put(gameLabel, full ? `${TEXT.game} ${game}` : "");
      const myServe = w.phase === "serve" && w.score.server === human && !w.players[human].stroke;
      put(prompt, myServe ? (mode === "touch" ? TEXT.serveTouch : TEXT.serveKeyboard) : "");
      if (calloutUntil > 0 && w.time >= calloutUntil) clearCallout();
      if (w.phase !== "point") put(banner, "");
    },
    /**
     * Pins the timing call-out just above the player's own head, where the eye already is. Anywhere fixed near the
     * top covers the opponent on a short screen. With no point given it falls back to its place under the scoreboard.
     */
    anchorCallout(at: { x: number; y: number } | null) {
      if (!at || calloutUntil === 0) {
        callout.style.left = "";
        callout.style.top = "";
        callout.classList.remove("is-anchored");
        return;
      }
      const edge = 80;
      callout.style.left = `${Math.min(Math.max(at.x, edge), Math.max(edge, root.clientWidth - edge))}px`;
      callout.style.top = `${Math.max(at.y, 150)}px`;
      callout.classList.add("is-anchored");
    },
    onEvent(e: WorldEvent, w: World) {
      if ((e.type === "hit" || e.type === "miss") && e.side === human && !(e.type === "hit" && e.shot.startsWith("serve"))) {
        const grade = e.type === "miss" ? "miss" : e.grade;
        // A dive that got there is named for what it was: the grade under it is always "Tốt" or worse.
        const dived = e.type === "hit" && w.players[e.side].stroke?.dive != null;
        callout.textContent = dived && grade === "good" ? SAVE_TEXT : GRADE_TEXT[grade];
        callout.className = `sn-callout is-${grade}${callout.classList.contains("is-anchored") ? " is-anchored" : ""}`;
        calloutUntil = w.time + 0.7;
      }
      if (e.type === "point") {
        banner.textContent = `${TEXT.pointTo} ${names[e.to]} · ${REASON_TEXT[e.reason]}`;
        // Remember the score with this point on it, in case it ends the game.
        shown = { points: { ...shown.points, [e.to]: shown.points[e.to] + 1 }, game: shown.game };
      }
      if (e.type === "gameOver") {
        held = shown;
        const loser: Side = e.winner === "A" ? "B" : "A";
        const tally = `${held.points[e.winner]}–${held.points[loser]}`;
        const full = w.score.format.gamesToWin > 1;
        banner.textContent = full ? `${names[e.winner]} ${TEXT.wonGame} ${held.game} · ${tally}` : `${names[e.winner]} ${TEXT.wonMatch} · ${tally}`;
      }
    },
    dispose() {
      board.remove();
      callout.remove();
      banner.remove();
      prompt.remove();
      guide.remove();
    },
  };
}
