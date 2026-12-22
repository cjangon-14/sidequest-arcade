import { bindPause, button, choice, createShell, scoreboard } from "../../js/core/shell.js";
import { formatTime, h } from "../../js/core/dom.js";
import { cues, play } from "../../js/core/sound.js";
import { getStats, updateStats } from "../../js/core/storage.js";
import { createGame, levels, minesLeft, open, openAround, toggleFlag } from "./engine.js";

const LONG_PRESS = 380;
const flagSvg = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="#f4efe2" d="M4 1h2v14H4z"/><path fill="#f0704f" d="M6 1h8l-3 3.5L14 8H6z"/></svg>';
const mineSvg = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="#22211d" d="M4 4h8v8H4zM7 1h2v14H7zM1 7h14v2H1z"/><path fill="#f4efe2" d="M6 6h2v2H6z"/></svg>';

const shell = createShell("minesweeper", {
  howTo: [
    "Open every square that isn't a mine. A number tells you how many mines touch that square.",
    "Your first square is always safe.",
    "Right-click or press and hold to plant a flag, or turn on flag mode and tap.",
    "Click an open number that has all its flags to open everything else around it.",
    "With the keyboard: arrow keys move, <kbd>Enter</kbd> opens, <kbd>F</kbd> flags. <kbd>P</kbd> or <kbd>Esc</kbd> pauses.",
  ],
});

let level = shell.pref("level", "small");
let game = null;
let phase = "ready"; // ready | playing | paused | over
let flagMode = false;
let elapsed = 0; // seconds before the current stretch of play
let startedAt = 0;
let ticker = null;
let overlayTimer = null;

const seconds = () => elapsed + (phase === "playing" ? (performance.now() - startedAt) / 1000 : 0);

// ---------- Field ----------
const field = h("div", { class: "field", role: "group", "aria-label": "Minefield" });
shell.stage.append(field);
let squares = [];

function build() {
  field.style.setProperty("--size", game.size);
  squares = game.cells.map((_, i) => h("button", {
    type: "button", tabindex: i === 0 ? 0 : -1, dataset: { index: i },
    class: (Math.floor(i / game.size) + i % game.size) % 2 ? "alt" : "",
  }));
  field.replaceChildren(...squares);
  render();
}

function render() {
  const lost = game.status === "lost";
  game.cells.forEach((cell, i) => {
    const square = squares[i];
    const showMine = lost && cell.mine && !cell.flag;
    square.classList.toggle("open", cell.open || showMine);
    square.classList.toggle("boom", game.exploded === i);
    const look = showMine ? "mine" : cell.flag ? "flag" : cell.open && cell.near ? String(cell.near) : "";
    if ((square.dataset.look ?? "") !== look) {
      square.dataset.look = look;
      square.innerHTML = look === "mine" ? mineSvg : look === "flag" ? flagSvg : look;
      square.dataset.near = cell.open ? cell.near : "";
    }
    const what = showMine ? "mine" : cell.flag ? "flagged" : !cell.open ? "closed" : cell.near || "clear";
    square.setAttribute("aria-label", `Row ${Math.floor(i / game.size) + 1}, column ${i % game.size + 1}, ${what}`);
  });
  updateScore();
}

// ---------- Input ----------
const indexOf = (event) => {
  const square = event.target.closest("button");
  return square ? Number(square.dataset.index) : -1;
};
let press = null;
let ignoreClick = false; // a long press already did something, so skip its click

field.addEventListener("pointerdown", (event) => {
  ignoreClick = false;
  if (event.pointerType === "mouse") return;
  const index = indexOf(event);
  press = {
    x: event.clientX, y: event.clientY,
    timer: setTimeout(() => {
      press = null;
      ignoreClick = true;
      flag(index);
      navigator.vibrate?.(20);
    }, LONG_PRESS),
  };
});
const cancelPress = () => { clearTimeout(press?.timer); press = null; };
field.addEventListener("pointermove", (event) => {
  if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) cancelPress();
});
field.addEventListener("pointerup", cancelPress);
field.addEventListener("pointercancel", cancelPress);
field.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  // Touch browsers also send this for a long press, which is handled above.
  if (event.pointerType === "touch" || press || ignoreClick) return;
  flag(indexOf(event));
});
field.addEventListener("click", (event) => {
  if (ignoreClick) { ignoreClick = false; return; }
  const index = indexOf(event);
  if (index < 0) return;
  if (flagMode && !game.cells[index].open) flag(index);
  else openSquare(index);
});
field.addEventListener("keydown", (event) => {
  const index = indexOf(event);
  if (index < 0 || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key.toLowerCase() === "f") { flag(index); return; }
  const row = Math.floor(index / game.size);
  const col = index % game.size;
  const to = { ArrowUp: [row - 1, col], ArrowDown: [row + 1, col], ArrowLeft: [row, col - 1], ArrowRight: [row, col + 1] }[event.key];
  if (!to) return;
  event.preventDefault();
  if (Math.min(...to) < 0 || Math.max(...to) >= game.size) return;
  const next = squares[to[0] * game.size + to[1]];
  squares[index].tabIndex = -1;
  next.tabIndex = 0;
  next.focus();
});

// ---------- Play ----------
const canPlay = () => phase === "ready" || phase === "playing";

function openSquare(index) {
  if (!canPlay()) return;
  const before = game.cells.filter((c) => c.open).length;
  const changed = game.cells[index].open ? openAround(game, index) : open(game, index);
  if (!changed) return;
  if (phase === "ready") run();
  render();
  if (game.status !== "playing") { finish(); return; }
  const opened = game.cells.filter((c) => c.open).length - before;
  play(opened > 4 ? [[420, 0.04], [560, 0.06]] : [[420, 0.04]]);
  shell.announce(opened > 1 ? `${opened} squares opened` : `${game.cells[index].near || "Clear"}`);
}

function flag(index) {
  if (!canPlay() || !toggleFlag(game, index)) return;
  play([[game.cells[index].flag ? 700 : 500, 0.04]]);
  shell.announce(game.cells[index].flag ? "Flag planted" : "Flag removed");
  render();
}

function run() {
  phase = "playing";
  startedAt = performance.now();
  ticker = setInterval(updateScore, 250);
  updatePanel();
}

function stop(nextPhase) {
  elapsed = seconds();
  phase = nextPhase;
  clearInterval(ticker);
  updatePanel();
}

function finish() {
  stop("over");
  const won = game.status === "won";
  const time = Math.floor(elapsed);
  const previous = getStats("minesweeper").bestTime?.[level];
  updateStats("minesweeper", (stats) => {
    const key = won ? "wins" : "losses";
    stats[key] = (stats[key] ?? 0) + 1;
    if (won) stats.bestTime = { ...stats.bestTime, [level]: Math.min(time, previous ?? Infinity) };
  });
  updateScore();
  if (won) cues.win(); else cues.lose();
  const isRecord = won && (previous === undefined || time < previous);
  const title = won ? "Field cleared" : "Boom";
  const text = !won ? "That one was a mine."
    : isRecord ? `${formatTime(time)}, your best time on this size.` : `${formatTime(time)}. Your best is ${formatTime(previous)}.`;
  shell.announce(`${title}. ${text}`);
  overlayTimer = setTimeout(() => shell.overlay.show({
    title, text, actions: [["Play again", start], ["Look at the field", () => shell.overlay.hide()]],
  }), won ? 500 : 1100); // time to see which mine it was
}

function start() {
  clearInterval(ticker);
  clearTimeout(overlayTimer);
  shell.overlay.hide();
  game = createGame(level);
  phase = "ready";
  elapsed = 0;
  build();
  updatePanel();
}

function pause() {
  if (phase !== "playing") return;
  cancelPress();
  stop("paused");
  shell.overlay.show({ title: "Paused", tone: "solid", actions: [["Keep playing", resume], ["Restart", start]] });
}
function resume() {
  shell.overlay.hide();
  run();
}
const togglePause = () => (phase === "paused" ? resume() : pause());
bindPause({ toggle: togglePause, pause });

// ---------- Panel ----------
const score = scoreboard([{ key: "mines", label: "Mines left" }, { key: "time", label: "Time" }, { key: "best", label: "Best time" }]);
const pauseButton = button("Pause", togglePause);
const flagButton = button("Flag mode: off", () => {
  flagMode = !flagMode;
  flagButton.textContent = `Flag mode: ${flagMode ? "on" : "off"}`;
  flagButton.setAttribute("aria-pressed", String(flagMode));
}, "flag-mode");
flagButton.setAttribute("aria-pressed", "false");

function updateScore() {
  const best = getStats("minesweeper").bestTime?.[level];
  score.set("mines", minesLeft(game));
  score.set("time", formatTime(seconds()));
  score.set("best", best === undefined ? "–" : formatTime(best));
}
function updatePanel() {
  pauseButton.disabled = phase !== "playing" && phase !== "paused";
  pauseButton.textContent = phase === "paused" ? "Keep playing" : "Pause";
}

shell.hud.append(score.element);
shell.panel.append(
  h("div", { class: "btn-row" }, flagButton, pauseButton, button("Restart", start)),
  choice({
    label: "Field", name: "level", value: level,
    options: Object.entries(levels).map(([key, { size }]) => [key, `${size} × ${size}`]),
    onChange: (value) => { level = value; shell.setPref("level", value); start(); },
  }).element,
);
start();
