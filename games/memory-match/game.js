import { bindPause, button, choice, createShell, scoreboard } from "../../js/core/shell.js";
import { formatTime, h } from "../../js/core/dom.js";
import { cues, play } from "../../js/core/sound.js";
import { getStats, updateStats } from "../../js/core/storage.js";
import { closeOpen, createGame, flip } from "./engine.js";
import { loot } from "./loot.js";

const MISS_MS = 950;
const cardBack = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#e9b440" d="M8 32h8v8H8zM18 32h8v8h-8zM18 22h8v8h-8zM28 22h8v8h-8z"/><path fill="#f0704f" d="M28 6h4v14h-4zM32 6h12l-4 5 4 5H32z"/></svg>';

const shell = createShell("memory-match", {
  howTo: [
    "Turn over two cards. If they match, they stay up. If not, remember what you saw.",
    "Find every pair in as little time as you can. The clock starts with your first card.",
    "Click or tap, or use <kbd>Tab</kbd> or the arrow keys, then <kbd>Enter</kbd>.",
    "<kbd>P</kbd> or <kbd>Esc</kbd> pauses and hides the cards.",
  ],
});

let level = shell.pref("level", "easy");
let game = null;
let phase = "ready"; // ready | playing | paused | over
let elapsed = 0; // seconds before the current stretch of play
let startedAt = 0;
let ticker = null;
let missTimeout = null;

const seconds = () => elapsed + (phase === "playing" ? (performance.now() - startedAt) / 1000 : 0);

// ---------- Cards ----------
const cardsEl = h("div", { class: "cards", role: "group", "aria-label": "Cards" });
shell.stage.append(cardsEl);
let cardEls = [];

function deal() {
  document.body.dataset.level = level;
  cardEls = game.cards.map(({ symbol }, i) => h("button", { type: "button", class: "memory-card", onclick: () => onCard(i) },
    h("span", { class: "faces" }, h("span", { class: "face back", html: cardBack }), h("span", { class: "face front", html: loot[symbol] }))));
  cardsEl.replaceChildren(...cardEls);
  render();
}

function render() {
  game.cards.forEach(({ symbol, matched }, i) => {
    const open = matched || game.open.includes(i);
    cardEls[i].classList.toggle("open", open);
    cardEls[i].classList.toggle("matched", matched);
    cardEls[i].setAttribute("aria-label", `Card ${i + 1}, ${open ? symbol : "face down"}${matched ? ", matched" : ""}`);
  });
  updateScore();
}

cardsEl.addEventListener("keydown", (event) => {
  const columns = getComputedStyle(cardsEl).gridTemplateColumns.split(" ").length;
  const step = { ArrowUp: -columns, ArrowDown: columns, ArrowLeft: -1, ArrowRight: 1 }[event.key];
  const from = cardEls.indexOf(event.target.closest(".memory-card"));
  if (!step || from < 0) return;
  event.preventDefault();
  cardEls[from + step]?.focus();
});

// ---------- Play ----------
function onCard(i) {
  if (phase === "paused" || phase === "over") return;
  // Picking the next card early turns the last two back straight away.
  if (game.open.length === 2 && !game.open.includes(i)) closeMiss();
  const result = flip(game, i);
  if (!result) return;
  if (phase === "ready") run();

  const { symbol } = game.cards[i];
  if (result === "first") play([[420, 0.05]]);
  if (result === "match") play([[520, 0.07], [780, 0.12]]);
  if (result === "miss") {
    play([[420, 0.05], [260, 0.12]]);
    missTimeout = setTimeout(closeMiss, MISS_MS);
  }
  shell.announce(`${symbol}${{ first: "", match: ", a match", miss: ", no match", complete: ", all pairs found" }[result]}`);
  render();
  if (result === "complete") finish();
}

function closeMiss() {
  clearTimeout(missTimeout);
  closeOpen(game);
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
  const time = Math.floor(elapsed);
  const previous = getStats("memory-match").bestTime?.[level];
  const isRecord = previous === undefined || time < previous;
  updateStats("memory-match", (stats) => {
    stats.completed = (stats.completed ?? 0) + 1;
    stats.bestTime = { ...stats.bestTime, [level]: Math.min(time, previous ?? Infinity) };
    stats.bestMoves = { ...stats.bestMoves, [level]: Math.min(game.moves, stats.bestMoves?.[level] ?? Infinity) };
  });
  updateScore();
  cues.win();
  setTimeout(() => {
    if (phase !== "over") return;
    shell.overlay.show({
      title: "All pairs found",
      text: `${formatTime(time)} in ${game.moves} moves. ${isRecord ? "That's your best time at this level." : `Your best is ${formatTime(previous)}.`}`,
      actions: [["Play again", start]],
    });
  }, 600);
}

function start() {
  clearInterval(ticker);
  clearTimeout(missTimeout);
  shell.overlay.hide();
  game = createGame(level, Object.keys(loot));
  phase = "ready";
  elapsed = 0;
  deal();
  updatePanel();
}

function pause() {
  if (phase !== "playing") return;
  stop("paused");
  shell.overlay.show({ title: "Paused", text: "No peeking.", tone: "solid", actions: [["Keep playing", resume], ["Restart", start]] });
}
function resume() {
  shell.overlay.hide();
  run();
}
const togglePause = () => (phase === "paused" ? resume() : pause());
bindPause({ toggle: togglePause, pause });

// ---------- Panel ----------
const score = scoreboard([{ key: "time", label: "Time" }, { key: "moves", label: "Moves" }, { key: "best", label: "Best time" }]);
const pauseButton = button("Pause", togglePause);

function updateScore() {
  const best = getStats("memory-match").bestTime?.[level];
  score.set("time", formatTime(seconds()));
  score.set("moves", game.moves);
  score.set("best", best === undefined ? "–" : formatTime(best));
}
function updatePanel() {
  pauseButton.disabled = phase !== "playing" && phase !== "paused";
  pauseButton.textContent = phase === "paused" ? "Keep playing" : "Pause";
}

shell.hud.append(score.element);
shell.panel.append(
  h("div", { class: "btn-row" }, pauseButton, button("Restart", start)),
  choice({
    label: "Cards", name: "level", value: level,
    options: [["easy", "12"], ["medium", "16"], ["hard", "24"]],
    onChange: (value) => { level = value; shell.setPref("level", value); start(); },
  }).element,
);
start();
