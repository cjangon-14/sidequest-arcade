import { bindPause, button, createShell, isTypingTarget, scoreboard } from "../../js/core/shell.js";
import { createCanvas, createLoop } from "../../js/core/canvas.js";
import { h } from "../../js/core/dom.js";
import { cues, play } from "../../js/core/sound.js";
import { getStats, updateStats } from "../../js/core/storage.js";
import { BALL, COURT, PADDLE, createGame, launch, movePaddle, startLevel, step } from "./engine.js";

const STEP = 1 / 120;
const ROW_COLORS = ["#f0704f", "#e9b440", "#93b65c", "#a5d3c7", "#4b958b", "#d98aa0", "#f4efe2"];

const shell = createShell("breakout", {
  howTo: [
    "Knock out every brick to reach the next level. You have three balls.",
    "Move with <kbd>←</kbd> <kbd>→</kbd> or <kbd>A</kbd> <kbd>D</kbd>, the mouse, or by dragging on the court.",
    "Launch the ball with <kbd>Space</kbd>, a click or a tap.",
    "Framed bricks need two hits. Higher rows score more.",
    "<kbd>P</kbd> or <kbd>Esc</kbd> pauses.",
  ],
});

let game = createGame();
let phase = "ready"; // ready | playing | paused | between | over
let leftover = 0;
let target = null; // where the mouse or finger wants the paddle
const keys = new Set();

// ---------- Drawing ----------
const { canvas, render } = createCanvas(shell.stage, COURT.width, COURT.height, (ctx) => {
  for (const brick of game.bricks) {
    ctx.fillStyle = ROW_COLORS[brick.row % ROW_COLORS.length];
    ctx.fillRect(brick.x, brick.y, brick.width, brick.height);
    if (brick.hits > 1) {
      ctx.strokeStyle = "#22211d";
      ctx.lineWidth = 3;
      ctx.strokeRect(brick.x + 4.5, brick.y + 4.5, brick.width - 9, brick.height - 9);
    }
  }
  ctx.fillStyle = "#f4efe2";
  ctx.fillRect(game.paddle.x - PADDLE.width / 2, PADDLE.y, PADDLE.width, PADDLE.height);
  ctx.fillStyle = "#e9b440";
  ctx.fillRect(game.ball.x - BALL.size / 2, game.ball.y - BALL.size / 2, BALL.size, BALL.size);
});

// ---------- Input ----------
const keyOf = (event) => (event.key.length === 1 ? event.key.toLowerCase() : event.key);
addEventListener("keydown", (event) => {
  const key = keyOf(event);
  if (phase !== "playing" || isTypingTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
  if (key === " ") {
    if (event.target instanceof HTMLButtonElement) return; // Space presses the focused button
    event.preventDefault();
    if (launch(game)) play([[440, 0.05]]);
  } else if (["ArrowLeft", "ArrowRight", "a", "d"].includes(key)) {
    event.preventDefault();
    keys.add(key);
    target = null;
  }
});
addEventListener("keyup", (event) => keys.delete(keyOf(event)));

const follow = (event) => {
  if (phase !== "playing") return;
  const box = canvas.getBoundingClientRect();
  if (!box.width) return; // not laid out, e.g. in a hidden tab
  target = ((event.clientX - box.left) / box.width) * COURT.width;
};
canvas.addEventListener("pointermove", follow);
canvas.addEventListener("pointerdown", follow);
// Launching on release lets a finger slide the paddle into place first.
canvas.addEventListener("pointerup", () => {
  if (phase === "playing" && launch(game)) play([[440, 0.05]]);
});

function input() {
  if (target !== null) return { target };
  const left = keys.has("ArrowLeft") || keys.has("a");
  const right = keys.has("ArrowRight") || keys.has("d");
  return { direction: right - left };
}

// ---------- Game loop ----------
const loop = createLoop((elapsed) => {
  leftover += elapsed;
  while (leftover >= STEP && phase === "playing") {
    leftover -= STEP;
    movePaddle(game, input(), STEP);
    handle(step(game, STEP));
  }
  render();
});

function handle(event) {
  if (event === "wall") play([[260, 0.03]], { volume: 0.04 });
  else if (event === "paddle") play([[440, 0.05]]);
  else if (event === "crack") play([[330, 0.05]]);
  else if (event === "brick") { play([[620, 0.05]]); updateScore(); }
  else if (event === "lost") {
    play([[220, 0.12], [160, 0.2]]);
    shell.announce(`Ball lost. ${game.lives} left.`);
    updateScore();
  } else if (event === "cleared") levelCleared();
  else if (event === "over") finish();
}

function levelCleared() {
  phase = "between";
  loop.stop();
  updateScore();
  saveBest();
  cues.win();
  const next = game.level + 1;
  shell.announce(`Level ${game.level} cleared`);
  shell.overlay.show({
    title: `Level ${game.level} cleared`,
    text: `${game.score} points. The next one is faster.`,
    actions: [[`Start level ${next}`, () => { startLevel(game, next); updateScore(); resume(); }]],
  });
  updatePanel();
}

/** Saves the score so far, so leaving mid-game doesn't lose a record. */
function saveBest() {
  updateStats("breakout", (stats) => {
    stats.best = Math.max(stats.best ?? 0, game.score);
    stats.bestLevel = Math.max(stats.bestLevel ?? 0, game.level);
  });
}

let bestBefore = 0;
function finish() {
  phase = "over";
  loop.stop();
  saveBest();
  updateScore();
  const isRecord = game.score > bestBefore;
  if (isRecord) cues.win(); else cues.lose();
  const title = isRecord ? "New high score" : "Game over";
  shell.announce(`${title}. ${game.score} points.`);
  shell.overlay.show({
    title,
    text: `${game.score} points, on level ${game.level}.${isRecord ? "" : ` Your best is ${bestBefore}.`}`,
    actions: [["Play again", start]],
  });
  updatePanel();
}

// ---------- Flow ----------
function start() {
  bestBefore = getStats("breakout").best ?? 0;
  game = createGame();
  updateScore();
  resume();
}

function resume() {
  shell.overlay.hide();
  phase = "playing";
  leftover = 0;
  target = null;
  keys.clear();
  document.activeElement?.blur(); // so Space launches instead of pressing a button
  updatePanel();
  loop.start();
}

function pause() {
  if (phase !== "playing") return;
  phase = "paused";
  loop.stop();
  updatePanel();
  shell.overlay.show({ title: "Paused", actions: [["Keep playing", resume], ["Restart", start]] });
}
const togglePause = () => (phase === "paused" ? resume() : pause());
bindPause({ toggle: togglePause, pause });

// ---------- Panel ----------
const score = scoreboard([{ key: "score", label: "Score" }, { key: "lives", label: "Balls" }, { key: "level", label: "Level" }]);
const note = h("p", { class: "hud-note" });
const pauseButton = button("Pause", togglePause);

function updateScore() {
  score.set("score", game.score);
  score.set("lives", game.lives);
  score.set("level", game.level);
  const best = Math.max(getStats("breakout").best ?? 0, game.score);
  note.textContent = best ? `Best score: ${best}` : "";
}
function updatePanel() {
  pauseButton.disabled = phase !== "playing" && phase !== "paused";
  pauseButton.textContent = phase === "paused" ? "Keep playing" : "Pause";
}

shell.hud.append(score.element, note);
shell.panel.append(h("div", { class: "btn-row" }, pauseButton, button("Restart", start)));
updateScore();
updatePanel();
shell.overlay.show({
  title: "One ball, many bricks",
  text: "Slide into place, then click, tap or press Space to launch.",
  actions: [["Start", start]],
});
