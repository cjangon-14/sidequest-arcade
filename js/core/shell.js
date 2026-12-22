/**
 * The game shell: everything around a game that should look and behave the
 * same everywhere. A game calls createShell() and fills in the pieces it needs.
 */
import { h } from "./dom.js";
import { icons } from "./icons.js";
import { logo, settingsButtons } from "./header.js";
import { getPref, setPref } from "./storage.js";
import { getGame, nextGame } from "../registry.js";

const ROOT = "../../";

/**
 * @param {string} id            registry id
 * @param {object} options
 * @param {string[]} options.howTo      one instruction per item (may contain <kbd>)
 */
export function createShell(id, { howTo }) {
  const game = getGame(id);
  const next = nextGame(id);

  const stage = h("section", { class: "stage", "aria-label": `${game.title} game area` });
  const hud = h("section", { class: "hud", "aria-label": "Score" });
  const panel = h("aside", { class: "panel", "aria-label": "Controls and settings" });
  const live = h("div", { class: "sr-only", role: "status", "aria-live": "polite" });

  document.body.classList.add("game-page", `game-${id}`);
  document.body.prepend(
    h("header", { class: "game-header" },
      logo(ROOT),
      h("a", { class: "back-link", href: `${ROOT}#games` }, h("span", { html: icons.back }), "Arcade"),
      h("h1", {}, game.title),
      settingsButtons(),
    ),
    h("main", { class: "game-layout" }, hud, stage, panel),
    h("footer", { class: "game-footer" },
      h("details", { class: "how-to", open: matchMedia("(min-width: 900px)").matches },
        h("summary", {}, "How to play"),
        h("ul", {}, howTo.map((line) => h("li", { html: line })))),
      h("a", { class: "next-game", href: `../${next.id}/` }, h("span", {}, "Next side quest"), h("strong", {}, next.title)),
    ),
    live,
  );

  return {
    game,
    hud,
    stage,
    panel,
    announce(message) { live.textContent = message; },
    pref: (name, fallback) => getPref(id, name, fallback),
    setPref: (name, value) => setPref(id, name, value),
    overlay: createOverlay(stage),
  };
}

/** A group of related controls in the side panel, with an optional heading. */
export const panelGroup = (title, ...children) =>
  h("section", { class: "panel-group" }, title && h("h2", {}, title), ...children);

/** Row of score boxes. Returns the element plus set(key, value). */
export function scoreboard(entries) {
  const values = {};
  const element = h("dl", { class: "scoreboard" }, entries.map(({ key, label, value = 0 }) => {
    values[key] = h("dd", {}, String(value));
    return h("div", {}, h("dt", {}, label), values[key]);
  }));
  return { element, set(key, value) { values[key].textContent = String(value); } };
}

export const button = (label, onclick, variant = "") =>
  h("button", { class: `btn ${variant}`.trim(), type: "button", onclick }, label);

/** Segmented single-choice setting. options: [[value, label], ...] */
export function choice({ label, name, options, value, onChange }) {
  const element = h("fieldset", { class: "choice" },
    h("legend", {}, label),
    h("div", { class: "choice-row" }, options.map(([optionValue, optionLabel]) =>
      h("label", {},
        h("input", {
          type: "radio",
          name,
          value: optionValue,
          checked: optionValue === value,
          onchange: (event) => {
            // After a click, let go of focus so arrow keys control the game again.
            if (!event.target.matches(":focus-visible")) event.target.blur();
            onChange(optionValue);
          },
        }),
        h("span", {}, optionLabel)))));
  return { element, setDisabled(disabled) { element.disabled = disabled; } };
}

/** Start, pause and game-over messages, laid over the stage. */
function createOverlay(stage) {
  let element = null;
  return {
    get open() { return element !== null; },
    /** actions: [[label, handler, variant?], ...]; the first gets focus. */
    show({ title, text, actions = [], body = null, tone = "" }) {
      this.hide();
      const buttons = actions.map(([label, handler, variant]) => button(label, handler, variant ?? "btn-ghost"));
      if (buttons[0] && !actions[0][2]) buttons[0].className = "btn btn-primary";
      element = h("div", { class: `overlay ${tone}`.trim(), role: "group", "aria-label": title },
        h("div", { class: "overlay-box" },
          h("h2", {}, title),
          text && h("p", {}, text),
          body,
          buttons.length > 0 && h("div", { class: "overlay-actions" }, buttons)));
      stage.append(element);
      buttons[0]?.focus({ preventScroll: true });
    },
    hide() {
      element?.remove();
      element = null;
    },
  };
}

/**
 * Pause controls shared by real-time games: P or Escape toggles, and the game
 * pauses by itself when the tab or window loses focus.
 */
export function bindPause({ toggle, pause }) {
  addEventListener("keydown", (event) => {
    if (event.repeat || (event.key !== "Escape" && event.key.toLowerCase() !== "p")) return;
    event.preventDefault();
    toggle();
  });
  addEventListener("blur", pause);
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
}

/**
 * Swipes on an element, reported as "up" | "down" | "left" | "right".
 * With repeat, one long drag can report several turns.
 */
export function bindSwipe(element, onSwipe, { distance = 24, repeat = false } = {}) {
  element.style.touchAction = "none";
  let start = null;
  element.addEventListener("pointerdown", (event) => { start = { x: event.clientX, y: event.clientY, id: event.pointerId }; });
  addEventListener("pointermove", (event) => {
    if (!start || event.pointerId !== start.id) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < distance) return;
    start = repeat ? { x: event.clientX, y: event.clientY, id: start.id } : null;
    onSwipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  });
  const end = () => { start = null; };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
}

const arrowDirections = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", s: "down", a: "left", d: "right",
};

/** The direction for a key press, or undefined. */
export const directionOf = (event) =>
  (event.ctrlKey || event.metaKey || event.altKey ? undefined
    : arrowDirections[event.key.length === 1 ? event.key.toLowerCase() : event.key]);

/** True when a key press belongs to a form control rather than the game. */
export const isTypingTarget = (target) => target instanceof HTMLElement && target.matches("input, select, textarea");
