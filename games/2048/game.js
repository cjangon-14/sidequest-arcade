import { bindSwipe, button, createShell, directionOf, isTypingTarget, scoreboard } from "../../js/core/shell.js";
import { h } from "../../js/core/dom.js";
import { cues, play } from "../../js/core/sound.js";
import { getStats, updateStats } from "../../js/core/storage.js";
import { GOAL, SIZE, addTile, canMove, createGame, fromValues, highestTile, slide, toValues } from "./engine.js";

const SLIDE_MS = 100; // matches the tile transition in style.css
const UNDO_LIMIT = 20;

const shell = createShell("2048", {
  howTo: [
    "Slide all the tiles with the arrow keys or <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>, or swipe on the board.",
    "Two tiles with the same number merge into one. A new tile appears after every move.",
    "Make a 2048 tile to win, then keep going if you like. A full board with nothing to merge ends the game.",
    "Your game is saved in this browser, so you can leave and come back.",
  ],
});

let state = null;
let past = [];
let reachedGoal = false;

// ---------- Board ----------
const position = (i) => `--row:${Math.floor(i / SIZE)};--col:${i % SIZE}`;
const tilesEl = h("div", { class: "tiles" });
const boardEl = h("div", { class: "board-2048", role: "img" },
  h("div", { class: "slots" }, Array.from({ length: SIZE * SIZE }, (_, i) => h("div", { class: "slot", style: position(i) }))),
  tilesEl);
shell.stage.append(boardEl);

const elements = new Map(); // tile id -> element
let settle = null; // finishes the merge animation in progress

function placeTile({ id, value }, index, className = "") {
  let element = elements.get(id);
  if (!element) {
    element = h("div", { class: `tile ${className}`, dataset: { value, digits: String(value).length } }, h("span", {}, String(value)));
    elements.set(id, element);
    tilesEl.append(element);
  }
  element.style.cssText = position(index);
}

/** Draws the current state. merged tiles slide together first, then combine. */
function render(merged = [], className = "") {
  settle?.();
  const joining = new Map(merged.map((m) => [m.id, m]));
  const keep = new Set(state.cells.filter(Boolean).map((cell) => cell.id));
  const leaving = [];
  for (const { from, index } of merged) {
    for (const id of from) {
      const element = elements.get(id);
      element.style.cssText = position(index);
      leaving.push(element);
      elements.delete(id);
    }
  }
  for (const [id, element] of elements) {
    if (!keep.has(id)) { element.remove(); elements.delete(id); }
  }
  state.cells.forEach((cell, i) => { if (cell && !joining.has(cell.id)) placeTile(cell, i, className); });

  const finish = () => {
    clearTimeout(timer);
    settle = null;
    leaving.forEach((element) => element.remove());
    state.cells.forEach((cell, i) => { if (cell && joining.has(cell.id)) placeTile(cell, i, "merged"); });
  };
  const timer = setTimeout(finish, merged.length ? SLIDE_MS : 0);
  settle = finish;

  const values = toValues(state);
  const rows = Array.from({ length: SIZE }, (_, r) => values.slice(r * SIZE, r * SIZE + SIZE).map((v) => v || "empty").join(", "));
  boardEl.setAttribute("aria-label", `Board. ${rows.map((row, i) => `Row ${i + 1}: ${row}`).join(". ")}`);
}

// ---------- Play ----------
function move(direction) {
  if (shell.overlay.open) return;
  const result = slide(state, direction);
  if (!result.moved) return;
  settle?.(); // finish the previous slide before the state it needs goes away
  past = [...past, state].slice(-UNDO_LIMIT);
  state = addTile(result.state);
  render(result.merged, "new");
  play([[result.gained ? 330 + Math.min(600, Math.log2(result.gained) * 55) : 220, 0.06]]);
  if (result.gained) shell.announce(`Merged for ${result.gained}. Score ${state.score}.`);
  updateScore();
  save();

  if (!reachedGoal && highestTile(state) >= GOAL) {
    reachedGoal = true;
    updateStats("2048", (stats) => { stats.wins = (stats.wins ?? 0) + 1; });
    save();
    cues.win();
    shell.announce("You made 2048!");
    shell.overlay.show({
      title: "You made 2048",
      text: `${state.score.toLocaleString("en")} points so far.`,
      actions: [["Keep going", () => shell.overlay.hide()], ["New game", newGame]],
    });
  } else if (!canMove(state)) {
    gameOver();
  }
}

function gameOver() {
  cues.lose();
  shell.announce(`No moves left. Final score ${state.score}.`);
  setTimeout(() => shell.overlay.show({
    title: "No moves left",
    text: `${state.score.toLocaleString("en")} points, with a ${highestTile(state)} tile.`,
    actions: [["New game", newGame], ...(past.length ? [["Undo last move", undo]] : [])],
  }), SLIDE_MS * 3);
}

function undo() {
  if (past.length === 0) return;
  shell.overlay.hide();
  state = past.pop();
  render();
  updateScore();
  save();
  shell.announce(`Move taken back. Score ${state.score}.`);
}

function newGame() {
  shell.overlay.hide();
  state = createGame();
  past = [];
  reachedGoal = false;
  render([], "new");
  updateScore();
  save();
}

const save = () => shell.setPref("saved", { values: toValues(state), score: state.score, reachedGoal });

function load() {
  const saved = shell.pref("saved", null);
  const valid = Array.isArray(saved?.values) && saved.values.length === SIZE * SIZE && saved.values.some(Boolean);
  if (!valid) return newGame();
  state = fromValues(saved.values, saved.score);
  reachedGoal = saved.reachedGoal;
  render();
  updateScore();
  if (!canMove(state)) gameOver();
}

addEventListener("keydown", (event) => {
  const direction = directionOf(event);
  if (!direction || isTypingTarget(event.target)) return;
  event.preventDefault();
  move(direction);
});
bindSwipe(shell.stage, move);

// ---------- Panel ----------
const score = scoreboard([{ key: "score", label: "Score" }, { key: "best", label: "Best" }]);
const undoButton = button("Undo", undo);

function updateScore() {
  const best = getStats("2048").best ?? 0;
  if (state.score > best) {
    updateStats("2048", (stats) => {
      stats.best = state.score;
      stats.bestTile = Math.max(stats.bestTile ?? 0, highestTile(state));
    });
  }
  score.set("score", state.score.toLocaleString("en"));
  score.set("best", Math.max(best, state.score).toLocaleString("en"));
  undoButton.disabled = past.length === 0;
}

shell.hud.append(score.element);
shell.panel.append(h("div", { class: "btn-row" }, undoButton, button("New game", newGame)));
load();
