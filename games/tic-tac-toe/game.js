import { button, choice, createShell, scoreboard } from "../../js/core/shell.js";
import { h } from "../../js/core/dom.js";
import { cues, play } from "../../js/core/sound.js";
import { getStats, updateStats } from "../../js/core/storage.js";
import { chooseMove, createBoard, findWin, isDraw, other } from "./engine.js";

const BOT_DELAY = 450;
const RESULT_DELAY = 900; // long enough to see the winning line

const shell = createShell("tic-tac-toe", {
  howTo: [
    "Take turns. First to line up three marks wins: across, down or diagonally.",
    "You're X against the bot. Who goes first swaps every round.",
    "With the keyboard: arrow keys move between squares, <kbd>Enter</kbd> plays.",
  ],
});

let mode = shell.pref("mode", "bot");
let difficulty = shell.pref("difficulty", "medium");
let board = createBoard();
let turn = "X";
let starter = "X";
let over = false;
let timeout = null;

const isBotTurn = () => mode === "bot" && turn === "O" && !over;

// ---------- Board ----------
const marks = {
  X: '<svg class="mark mark-X" viewBox="0 0 100 100" aria-hidden="true"><path d="M26 25l49 51M75 26L25 75"/></svg>',
  O: '<svg class="mark mark-O" viewBox="0 0 100 100" aria-hidden="true"><path d="M52 23c-36-2-38 53-3 54 37 1 38-52 1-54"/></svg>',
};
const names = ["top left", "top middle", "top right", "middle left", "centre", "middle right", "bottom left", "bottom middle", "bottom right"];

const cells = names.map((_, i) => h("button", { type: "button", tabindex: i === 4 ? 0 : -1, onclick: () => onCell(i) }));
const cellsEl = h("div", { class: "ttt-cells", role: "group", "aria-label": "Board" }, cells);
cellsEl.addEventListener("keydown", (event) => {
  const step = { ArrowUp: -3, ArrowDown: 3, ArrowLeft: -1, ArrowRight: 1 }[event.key];
  const from = cells.indexOf(event.target);
  if (!step || from < 0) return;
  event.preventDefault();
  const to = from + step;
  const sameRow = Math.floor(to / 3) === Math.floor(from / 3);
  if (to < 0 || to > 8 || (Math.abs(step) === 1 && !sameRow)) return;
  cells[from].tabIndex = -1;
  cells[to].tabIndex = 0;
  cells[to].focus();
});
shell.stage.append(h("div", { class: "ttt" },
  h("div", { html: '<svg class="ttt-lines" viewBox="0 0 300 300" aria-hidden="true"><path d="M100 12c3 90-3 180 1 276M200 11c-3 95 3 185-1 278M12 100c95 4 180-3 276 1M11 200c90-4 185 3 278-1"/></svg>' }),
  cellsEl));

function render() {
  const win = findWin(board);
  cells.forEach((cell, i) => {
    const mark = board[i] ?? "";
    if (cell.dataset.mark !== mark) {
      cell.dataset.mark = mark;
      cell.innerHTML = mark ? marks[mark] : "";
    }
    cell.classList.toggle("faded", over && !win?.line.includes(i));
    cell.setAttribute("aria-label", `${names[i]}, ${mark || "empty"}`);
    // aria-disabled keeps squares reachable by keyboard while it's not your move
    cell.setAttribute("aria-disabled", String(!!mark || over || isBotTurn()));
  });
  const who = mode === "bot" ? (turn === "X" ? "Your turn" : "Bot's turn") : `${turn}'s turn`;
  note.textContent = over ? (win ? `${win.winner} has three in a row` : "Draw") : who;
}

// ---------- Play ----------
function onCell(i) {
  if (over || board[i] || isBotTurn()) return;
  playAt(i);
}

function playAt(i) {
  board[i] = turn;
  play([[turn === "X" ? 480 : 360, 0.07]]);
  shell.announce(`${turn} plays ${names[i]}`);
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
  if (isBotTurn()) timeout = setTimeout(() => playAt(chooseMove(board, "O", difficulty)), BOT_DELAY);
}

// Games against the bot and games against a friend are counted separately.
const scoreKeys = () => (mode === "bot"
  ? { X: "wins", O: "losses", draw: "draws" }
  : { X: "localX", O: "localO", draw: "localDraws" });

function finish(winner) {
  over = true;
  const key = scoreKeys()[winner ?? "draw"];
  updateStats("tic-tac-toe", (stats) => { stats[key] = (stats[key] ?? 0) + 1; });
  updateScore();
  render();

  const lost = mode === "bot" && winner === "O";
  if (!winner) cues.draw(); else if (lost) cues.lose(); else cues.win();
  const title = !winner ? "It's a draw" : mode === "bot" ? (lost ? "Bot wins" : "You win") : `${winner} wins`;
  shell.announce(title);
  timeout = setTimeout(() => {
    shell.overlay.show({ title, actions: [["Next round", nextRound]] });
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
  const stats = getStats("tic-tac-toe");
  const fresh = scoreboard([
    { key: "X", label: mode === "bot" ? "You (X)" : "X", value: stats[keys.X] ?? 0 },
    { key: "draw", label: "Draws", value: stats[keys.draw] ?? 0 },
    { key: "O", label: mode === "bot" ? "Bot (O)" : "O", value: stats[keys.O] ?? 0 },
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
      updateStats("tic-tac-toe", (stats) => { for (const key of Object.values(scoreKeys())) delete stats[key]; });
      updateScore();
    })),
  choice({
    label: "Opponent", name: "mode", value: mode,
    options: [["bot", "Bot"], ["pvp", "Friend"]],
    onChange: (value) => {
      mode = value;
      shell.setPref("mode", value);
      level.setDisabled(mode !== "bot");
      starter = "X";
      updateScore();
      startRound();
    },
  }).element,
  level.element,
);
updateScore();
startRound();
