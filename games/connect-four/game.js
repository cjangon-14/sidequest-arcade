import { button, choice, createShell, isTypingTarget, scoreboard } from "../../js/core/shell.js";
import { h } from "../../js/core/dom.js";
import { cues, play } from "../../js/core/sound.js";
import { getStats, updateStats } from "../../js/core/storage.js";
import { COLUMNS, ROWS, chooseColumn, createBoard, findWin, isDraw, landing, other } from "./engine.js";

const BOT_DELAY = 550;
const RESULT_DELAY = 1200; // long enough to see the winning four

const shell = createShell("connect-four", {
  howTo: [
    "Take turns dropping discs. First to line up four wins: across, down or diagonally.",
    "Click or tap a column, or press <kbd>1</kbd> to <kbd>7</kbd>.",
    "You're coral against the bot. Who goes first swaps every round.",
  ],
});

let mode = shell.pref("mode", "bot");
let difficulty = shell.pref("difficulty", "medium");
let board = createBoard();
let turn = 1; // 1 is coral (you), 2 is mustard (the bot)
let starter = 1;
let over = false;
let timeout = null;

const colorName = (player) => (player === 1 ? "Coral" : "Mustard");
const isBotTurn = () => mode === "bot" && turn === 2 && !over;

// ---------- Board ----------
const slots = Array.from({ length: COLUMNS * ROWS }, () => h("span", { class: "slot" }));
const columns = Array.from({ length: COLUMNS }, (_, c) =>
  h("button", { type: "button", onclick: () => onColumn(c) },
    Array.from({ length: ROWS }, (_, r) => slots[r * COLUMNS + c])));
const rack = h("div", { class: "rack", role: "group", "aria-label": "Board, seven columns" }, columns);
shell.stage.append(rack);

rack.addEventListener("keydown", (event) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  const from = columns.indexOf(event.target);
  if (!step || from < 0) return;
  event.preventDefault();
  columns[from + step]?.focus();
});
addEventListener("keydown", (event) => {
  if (isTypingTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
  const column = Number(event.key) - 1;
  if (column >= 0 && column < COLUMNS) onColumn(column);
});

function render() {
  const win = findWin(board);
  rack.classList.toggle("over", over);
  slots.forEach((slot, i) => {
    const player = board[i];
    if (Number(slot.dataset.player ?? 0) !== player) {
      slot.dataset.player = player;
      slot.replaceChildren(...(player ? [h("span", { class: `disc${player === 2 ? " two" : ""}`, style: `--row:${Math.floor(i / COLUMNS)}` })] : []));
    }
    slot.firstChild?.classList.toggle("win", !!win?.line.includes(i));
  });
  columns.forEach((column, c) => {
    const discs = Array.from({ length: ROWS }, (_, r) => board[(ROWS - 1 - r) * COLUMNS + c]).filter(Boolean).map(colorName);
    column.setAttribute("aria-label", `Column ${c + 1}, ${discs.length ? `from the bottom: ${discs.join(", ")}` : "empty"}`);
    column.setAttribute("aria-disabled", String(over || isBotTurn() || landing(board, c) < 0));
  });
  note.textContent = over ? (win ? `${colorName(win.winner)} has four in a row` : "Draw")
    : mode === "bot" ? (turn === 1 ? "Your turn" : "Bot is thinking") : `${colorName(turn)}'s turn`;
}

// ---------- Play ----------
function onColumn(column) {
  if (over || isBotTurn() || shell.overlay.open) return;
  drop(column);
}

function drop(column) {
  const spot = landing(board, column);
  if (spot < 0) return;
  board[spot] = turn;
  play([[turn === 1 ? 420 : 320, 0.05], [turn === 1 ? 280 : 220, 0.08]]);
  shell.announce(`${colorName(turn)} plays column ${column + 1}`);
  const win = findWin(board);
  if (win || isDraw(board)) {
    finish(win?.winner ?? null);
    return;
  }
  turn = other(turn);
  render();
  scheduleBot();
}

function scheduleBot() {
  clearTimeout(timeout);
  if (isBotTurn()) timeout = setTimeout(() => drop(chooseColumn(board, 2, difficulty)), BOT_DELAY);
}

// Games against the bot and games against a friend are counted separately.
const scoreKeys = () => (mode === "bot"
  ? { 1: "wins", 2: "losses", draw: "draws" }
  : { 1: "localOne", 2: "localTwo", draw: "localDraws" });

function finish(winner) {
  over = true;
  const key = scoreKeys()[winner ?? "draw"];
  updateStats("connect-four", (stats) => { stats[key] = (stats[key] ?? 0) + 1; });
  updateScore();
  render();

  const lost = mode === "bot" && winner === 2;
  if (!winner) cues.draw(); else if (lost) cues.lose(); else cues.win();
  const title = !winner ? "It's a draw" : mode === "bot" ? (lost ? "Bot wins" : "You win") : `${colorName(winner)} wins`;
  shell.announce(title);
  timeout = setTimeout(() => {
    shell.overlay.show({ title, actions: [["Next round", nextRound], ["Look at the board", () => shell.overlay.hide()]] });
  }, RESULT_DELAY);
}

function startRound() {
  clearTimeout(timeout);
  shell.overlay.hide();
  board = createBoard();
  turn = starter;
  over = false;
  render();
  scheduleBot();
}

function nextRound() {
  starter = other(starter);
  startRound();
}

// ---------- Panel ----------
let score = scoreboard([]);
const note = h("p", { class: "hud-note" });

function updateScore() {
  const keys = scoreKeys();
  const stats = getStats("connect-four");
  const fresh = scoreboard([
    { key: "one", label: mode === "bot" ? "You" : "Coral", value: stats[keys[1]] ?? 0 },
    { key: "draw", label: "Draws", value: stats[keys.draw] ?? 0 },
    { key: "two", label: mode === "bot" ? "Bot" : "Mustard", value: stats[keys[2]] ?? 0 },
  ]);
  score.element.replaceWith(fresh.element);
  score = fresh;
}

const level = choice({
  label: "Bot strength", name: "difficulty", value: difficulty,
  options: [["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]],
  onChange: (value) => { difficulty = value; shell.setPref("difficulty", value); startRound(); },
});
level.setDisabled(mode !== "bot");

shell.hud.append(score.element, note);
shell.panel.append(
  h("div", { class: "btn-row" },
    button("Restart round", () => (over ? nextRound() : startRound())),
    button("Reset score", () => {
      updateStats("connect-four", (stats) => { for (const key of Object.values(scoreKeys())) delete stats[key]; });
      updateScore();
    })),
  choice({
    label: "Opponent", name: "mode", value: mode,
    options: [["bot", "Bot"], ["pvp", "Friend"]],
    onChange: (value) => {
      mode = value;
      shell.setPref("mode", value);
      level.setDisabled(mode !== "bot");
      starter = 1;
      updateScore();
      startRound();
    },
  }).element,
  level.element,
);
updateScore();
startRound();
