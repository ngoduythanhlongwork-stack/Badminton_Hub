import type { Side } from "../sim/court";
import type { World, WorldEvent } from "../sim/world";
import type { InputMode } from "../input";
import { GRADE_TEXT, GUIDE, REASON_TEXT, TEXT } from "./strings";

const el = <K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className: string, text?: string) => {
  const node = doc.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function guideTable(doc: Document, mode: InputMode): HTMLElement {
  const box = el(doc, "div", "sn-guide");
  const list = el(doc, "dl", "sn-guide-keys");
  for (const [key, what] of GUIDE[mode]) {
    list.append(el(doc, "dt", "", key), el(doc, "dd", "", what));
  }
  box.append(list);
  for (const tip of GUIDE.tips) box.append(el(doc, "p", "sn-guide-tip", tip));
  return box;
}

/** Scoreboard, the timing call-out and the short messages around a point. */
export function createHud(root: HTMLElement, human: Side) {
  const doc = root.ownerDocument;
  const board = el(doc, "div", "sn-board");
  board.setAttribute("role", "status");
  const rows = {} as Record<Side, { row: HTMLElement; serve: HTMLElement; name: HTMLElement; games: HTMLElement; points: HTMLElement }>;
  for (const side of [human, human === "A" ? "B" : "A"] as Side[]) {
    const row = el(doc, "div", "sn-board-row");
    const serve = el(doc, "span", "sn-serve-dot");
    serve.setAttribute("aria-hidden", "true");
    const name = el(doc, "span", "sn-board-name");
    const games = el(doc, "span", "sn-board-games");
    const points = el(doc, "span", "sn-board-points", "0");
    row.append(serve, name, games, points);
    board.append(row);
    rows[side] = { row, serve, name, games, points };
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
      guide.replaceChildren(guideTable(doc, mode));
      guide.hidden = false;
    },
    hideGuide() {
      guide.hidden = true;
    },
    update(w: World) {
      const full = w.score.format.gamesToWin > 1;
      for (const side of ["A", "B"] as const) {
        const r = rows[side];
        r.points.textContent = String(w.score.points[side]);
        r.games.textContent = full ? String(w.score.games[side]) : "";
        r.row.classList.toggle("is-serving", w.score.server === side && w.phase !== "over");
      }
      gameLabel.textContent = full ? `${TEXT.game} ${w.score.gameNumber}` : "";
      const myServe = w.phase === "serve" && w.score.server === human && !w.players[human].stroke;
      prompt.textContent = myServe ? (mode === "touch" ? TEXT.serveTouch : TEXT.serveKeyboard) : "";
      if (calloutUntil > 0 && w.time >= calloutUntil) {
        callout.textContent = "";
        callout.className = "sn-callout";
        calloutUntil = 0;
      }
      if (w.phase !== "point") banner.textContent = "";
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
        callout.textContent = GRADE_TEXT[grade];
        callout.className = `sn-callout is-${grade}${callout.classList.contains("is-anchored") ? " is-anchored" : ""}`;
        calloutUntil = w.time + 0.7;
      }
      if (e.type === "point") banner.textContent = `${TEXT.pointTo} ${names[e.to]} · ${REASON_TEXT[e.reason]}`;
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
