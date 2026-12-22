import { bindPause, bindSwipe, button, createShell, directionOf, isTypingTarget, scoreboard } from "../../js/core/shell.js";
import { createCanvas, createLoop } from "../../js/core/canvas.js";
import { h } from "../../js/core/dom.js";
import { cues, play } from "../../js/core/sound.js";
import { getStats, updateStats } from "../../js/core/storage.js";
import { SIZE, createGame, levelOf, secondsPerStep, step, turn } from "./engine.js";

const CELL = 40;

const shell = createShell("snake", {
  howTo: [
    "Eat apples to grow. Hitting a wall or yourself ends the game.",
    "Steer with the arrow keys or <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>. On a touchscreen, swipe or use the buttons.",
    "Every third apple speeds things up.",
    "<kbd>P</kbd> or <kbd>Esc</kbd> pauses.",
  ],
});

let game = createGame();
let phase = "ready"; // ready | playing | paused | over
let progress = 1; // how far the snake has slid into its newest square, 0 to 1

// ---------- Drawing ----------
let colors = {};
function readColors() {
  const style = getComputedStyle(document.body);
  for (const name of ["grass", "grass-2", "snake", "stripe"]) colors[name] = style.getPropertyValue(`--${name}`).trim();
}
readColors();
document.addEventListener("sidequest:theme", () => { readColors(); render(); });

const centre = ({ x, y }) => [x * CELL + CELL / 2, y * CELL + CELL / 2];
const between = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

const { render } = createCanvas(shell.stage, SIZE * CELL, SIZE * CELL, (ctx) => {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      ctx.fillStyle = (x + y) % 2 ? colors.grass : colors["grass-2"];
      ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
    }
  }

  if (game.food) {
    const [x, y] = centre(game.food);
    ctx.fillStyle = "#e4532f";
    ctx.beginPath();
    ctx.arc(x, y + 3, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.snake;
    ctx.fillRect(x - 2, y - 17, 4, 9);
    ctx.fillRect(x + 2, y - 16, 9, 5);
  }

  // The body is one thick line, with both ends sliding between squares.
  const head = between(game.cells[1], game.cells[0], progress);
  const tail = between(game.lastTail, game.cells.at(-1), progress);
  const line = [head, ...game.cells.slice(1), tail].map(centre);
  const trace = (width, color, dash = []) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.lineJoin = "round";
    ctx.lineCap = dash.length ? "butt" : "round";
    ctx.beginPath();
    line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    ctx.setLineDash([]);
  };
  trace(28, colors.snake);
  trace(6, colors.stripe, [10, 14]);

  const [hx, hy] = line[0];
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate({ right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[game.direction]);
  ctx.fillStyle = colors.snake;
  ctx.fillRect(-14, -17, 32, 34);
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#f4efe2";
    ctx.fillRect(3, side * 9 - 5, 10, 10);
    ctx.fillStyle = "#22211d";
    ctx.fillRect(phase === "over" ? 4 : 8, side * 9 - 2.5, 5, 5);
  }
  ctx.fillStyle = "#e4532f";
  ctx.fillRect(18, -1.5, 9, 3);
  ctx.restore();
});

// ---------- Game loop ----------
const loop = createLoop((elapsed) => {
  progress += elapsed / secondsPerStep(game.score);
  while (progress >= 1 && phase === "playing") {
    progress -= 1;
    handle(step(game));
  }
  render();
});

function handle(event) {
  if (event === "ate") {
    const faster = levelOf(game.score) > levelOf(game.score - 1);
    play(faster ? [[520, 0.06], [780, 0.1]] : [[520, 0.07]]);
    updateScore();
  } else if (event === "died" || event === "won") {
    finish(event === "won");
  }
}

function finish(won) {
  phase = "over";
  progress = 1;
  loop.stop();
  const previousBest = getStats("snake").best ?? 0;
  updateStats("snake", (stats) => {
    stats.games = (stats.games ?? 0) + 1;
    stats.best = Math.max(previousBest, game.score);
  });
  updateScore();
  const isRecord = game.score > previousBest;
  if (won || isRecord) cues.win(); else cues.lose();
  const apples = `${game.score} ${game.score === 1 ? "apple" : "apples"}`;
  const title = won ? "You filled the field" : isRecord ? "New high score" : "Game over";
  shell.announce(`${title}. ${apples}.`);
  shell.overlay.show({
    title,
    text: isRecord ? `${apples}. That's your best yet.` : `${apples}. Your best is ${previousBest}.`,
    actions: [["Play again", start]],
  });
  updatePanel();
}

// ---------- Flow ----------
function start() {
  game = createGame();
  progress = 0;
  updateScore();
  resume();
}

function resume() {
  shell.overlay.hide();
  phase = "playing";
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

function steer(direction) {
  if (phase === "ready") start();
  if (phase === "playing" && turn(game, direction)) play([[300, 0.02]], { volume: 0.03 });
}

addEventListener("keydown", (event) => {
  const direction = directionOf(event);
  if (!direction || isTypingTarget(event.target)) return;
  event.preventDefault();
  if (!event.repeat) steer(direction);
});
bindSwipe(shell.stage, steer, { repeat: true });

// ---------- Panel ----------
const score = scoreboard([{ key: "score", label: "Apples" }, { key: "level", label: "Speed" }, { key: "best", label: "Best" }]);
const pauseButton = button("Pause", togglePause);

function updateScore() {
  score.set("score", game.score);
  score.set("level", levelOf(game.score));
  score.set("best", Math.max(getStats("snake").best ?? 0, game.score));
}
function updatePanel() {
  pauseButton.disabled = phase !== "playing" && phase !== "paused";
  pauseButton.textContent = phase === "paused" ? "Keep playing" : "Pause";
}

const pad = (direction, arrow) => h("button", {
  type: "button", style: `grid-area:${direction}`, "aria-label": `Turn ${direction}`,
  onpointerdown: (event) => { event.preventDefault(); steer(direction); },
}, arrow);

shell.hud.append(score.element);
shell.panel.append(
  h("div", { class: "dpad" }, pad("up", "↑"), pad("left", "←"), pad("down", "↓"), pad("right", "→")),
  h("div", { class: "btn-row" }, pauseButton, button("Restart", start)),
);
updateScore();
updatePanel();
shell.overlay.show({
  title: "Hungry?",
  text: "Press an arrow key or swipe to set off.",
  actions: [["Start", start]],
});
