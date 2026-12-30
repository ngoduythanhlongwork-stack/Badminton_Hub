import type { Difficulty } from "../sim/ai";
import type { Side } from "../sim/court";
import type { Score } from "../sim/rules";
import type { InputMode } from "../input";
import type { Venue } from "../venue";
import { guideTable } from "./hud";
import { CHARACTERS, DIFFICULTY_TEXT, FORMAT_TEXT, TEXT, VENUE_TEXT, type CharacterId } from "./strings";

export interface Settings {
  character: CharacterId;
  venue: Venue;
  difficulty: Difficulty;
  format: "quick" | "full";
}

export interface ScreenContext {
  settings: Settings;
  mode: InputMode;
  muted: boolean;
  result: { score: Score; human: Side; names: Record<Side, string> } | null;
  on: {
    quickPlay: () => void;
    /** A character or a court was picked on the setup screen, before the match is entered. */
    preview: (picked: { character: CharacterId; venue: Venue }) => void;
    enter: (s: Settings) => void;
    back: () => void;
    resume: () => void;
    toggleSound: () => void;
    quit: () => void;
    rematch: () => void;
    change: () => void;
  };
}

type Tag = keyof HTMLElementTagNameMap;

function h<K extends Tag>(doc: Document, tag: K, className = "", text?: string): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(doc: Document, label: string, onClick: () => void, primary = false): HTMLButtonElement {
  const b = h(doc, "button", primary ? "sn-btn sn-btn-primary" : "sn-btn", label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

function choice<T extends string>(doc: Document, legend: string, name: string, options: Array<{ value: T; label: string; detail?: string }>, current: T, onPick: (v: T) => void) {
  // More than four to choose from are set three across where the screen has the room.
  const set = h(doc, "fieldset", options.length > 4 ? "sn-choice sn-choice-many" : "sn-choice");
  set.append(h(doc, "legend", "", legend));
  const row = h(doc, "div", "sn-choice-row");
  for (const o of options) {
    const label = h(doc, "label", "sn-option");
    const input = h(doc, "input");
    input.type = "radio";
    input.name = name;
    input.value = o.value;
    input.checked = o.value === current;
    input.addEventListener("change", () => onPick(o.value));
    const text = h(doc, "span", "sn-option-text");
    text.append(h(doc, "strong", "", o.label));
    if (o.detail) text.append(h(doc, "small", "", o.detail));
    label.append(input, text);
    row.append(label);
  }
  set.append(row);
  return set;
}

export type ScreenName = "title" | "setup" | "paused" | "result" | "unsupported";

/** The game's name, in the pieces it may be broken into. The space keeps it one name for a screen reader. */
function logo(doc: Document): HTMLElement {
  const el = h(doc, "h1", "sn-logo");
  const [first, second] = TEXT.title;
  el.append(h(doc, "span", "", first), " ", h(doc, "span", "", second));
  return el;
}

/** Draws one menu into `host` and puts the keyboard focus on its main button. */
export function showScreen(host: HTMLElement, name: ScreenName | null, ctx: ScreenContext): void {
  const doc = host.ownerDocument;
  host.replaceChildren();
  host.hidden = name === null;
  host.dataset.screen = name ?? "";
  if (name === null) return;

  const panel = h(doc, "div", "sn-panel");
  let focus: HTMLElement | null = null;

  if (name === "title") {
    panel.classList.add("sn-panel-title");
    panel.append(logo(doc), h(doc, "p", "sn-tagline", TEXT.tagline));
    focus = button(doc, TEXT.quickPlay, ctx.on.quickPlay, true);
    // The way out, back to the site the game is part of. A link, because it leaves the page.
    const exit = h(doc, "a", "sn-btn sn-btn-exit", TEXT.exit);
    exit.href = "/";
    exit.setAttribute("aria-label", TEXT.exitTo);
    const actions = h(doc, "div", "sn-title-actions");
    actions.append(focus, exit);
    panel.append(actions);
  }

  if (name === "setup") {
    panel.classList.add("sn-panel-setup");
    const draft: Settings = { ...ctx.settings };
    panel.append(h(doc, "h2", "sn-heading", TEXT.quickPlay));
    panel.append(
      choice(
        doc,
        TEXT.character,
        "character",
        (Object.keys(CHARACTERS) as CharacterId[]).map((id) => ({ value: id, label: CHARACTERS[id].name, detail: CHARACTERS[id].blurb })),
        draft.character,
        (v) => {
          draft.character = v;
          ctx.on.preview(draft);
        },
      ),
      choice(
        doc,
        TEXT.venue,
        "venue",
        (Object.keys(VENUE_TEXT) as Venue[]).map((v) => ({ value: v, label: VENUE_TEXT[v].name, detail: VENUE_TEXT[v].detail })),
        draft.venue,
        (v) => {
          draft.venue = v;
          ctx.on.preview(draft);
        },
      ),
      choice(
        doc,
        TEXT.difficulty,
        "difficulty",
        (Object.keys(DIFFICULTY_TEXT) as Difficulty[]).map((d) => ({ value: d, label: DIFFICULTY_TEXT[d] })),
        draft.difficulty,
        (v) => (draft.difficulty = v),
      ),
      choice(
        doc,
        TEXT.format,
        "format",
        (["quick", "full"] as const).map((f) => ({ value: f, label: FORMAT_TEXT[f].name, detail: FORMAT_TEXT[f].detail })),
        draft.format,
        (v) => (draft.format = v),
      ),
    );
    const actions = h(doc, "div", "sn-actions");
    focus = button(doc, TEXT.enter, () => ctx.on.enter(draft), true);
    actions.append(focus, button(doc, TEXT.back, ctx.on.back));
    panel.append(actions);
  }

  if (name === "paused") {
    panel.append(h(doc, "h2", "sn-heading", TEXT.paused));
    focus = button(doc, TEXT.resume, ctx.on.resume, true);
    const sound = button(doc, ctx.muted ? TEXT.soundOff : TEXT.soundOn, () => {
      ctx.on.toggleSound();
      // The label carries the state ("bật" / "tắt"), so there is no pressed state to keep in step with it.
      sound.textContent = ctx.muted ? TEXT.soundOff : TEXT.soundOn;
    });
    const details = h(doc, "details", "sn-details");
    details.append(h(doc, "summary", "", TEXT.controls), guideTable(doc, ctx.mode));
    const actions = h(doc, "div", "sn-actions sn-actions-stack");
    actions.append(focus, sound, button(doc, TEXT.quit, ctx.on.quit));
    panel.append(actions, details);
  }

  if (name === "result" && ctx.result) {
    const { score, human, names } = ctx.result;
    const foe: Side = human === "A" ? "B" : "A";
    panel.append(h(doc, "h2", "sn-heading sn-result", score.winner === human ? TEXT.won : TEXT.lost));
    const table = h(doc, "table", "sn-score");
    for (const side of [human, foe]) {
      const tr = h(doc, "tr", side === score.winner ? "is-winner" : "");
      const who = h(doc, "th", "", names[side]);
      who.scope = "row";
      tr.append(who);
      for (const g of score.history) tr.append(h(doc, "td", "", String(g[side])));
      table.append(tr);
    }
    panel.append(table);
    const actions = h(doc, "div", "sn-actions");
    focus = button(doc, TEXT.rematch, ctx.on.rematch, true);
    actions.append(focus, button(doc, TEXT.change, ctx.on.change));
    const link = h(doc, "a", "sn-link", TEXT.realMatch);
    link.href = "/matches";
    panel.append(actions, link);
  }

  if (name === "unsupported") {
    panel.append(logo(doc), h(doc, "p", "sn-tagline", TEXT.noWebgl));
  }

  host.append(panel);
  focus?.focus({ preventScroll: true });
  // Tab stays inside the open menu: behind it is a match that must not be given the focus.
  host.onkeydown = (e) => {
    if (e.key !== "Tab") return;
    // Of a group of radio buttons only the chosen one takes the Tab key; the arrows move between the rest.
    const stops = Array.from(panel.querySelectorAll<HTMLElement>("button, a[href], input, summary")).filter(
      (el) => !el.hasAttribute("disabled") && !((el as HTMLInputElement).type === "radio" && !(el as HTMLInputElement).checked),
    );
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (!first || !last) return;
    const at = doc.activeElement;
    if (e.shiftKey && (at === first || !panel.contains(at))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (at === last || !panel.contains(at))) {
      e.preventDefault();
      first.focus();
    }
  };
}
