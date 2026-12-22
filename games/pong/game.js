import { bindPause, button, choice, createShell, isTypingTarget, scoreboard } from "../../js/core/shell.js";
import { createCanvas, createLoop } from "../../js/core/canvas.js";
import { h } from "../../js/core/dom.js";
import { cues, play } from "../../js/core/sound.js";
import { getStats, updateStats } from "../../js/core/storage.js";
import { BALL, COURT, PADDLE, computerTarget, createMatch, levels, movePaddle, step } from "./engine.js";

const STEP = 1 / 120;

const shell = createShell("pong", {
  howTo: [
    "Keep the ball out of your side. Hit it with the edge of your paddle for a sharper angle.",
    "One player: <kbd>W</kbd> <kbd>S</kbd> or <kbd>↑</kbd> <kbd>↓</kbd>, or move the mouse over the court.",
    "Two players: <kbd>W</kbd> <kbd>S</kbd> on the left, <kbd>↑</kbd> <kbd>↓</kbd> on the right.",
    "On a touchscreen, drag on your half of the court.",
    "<kbd>P</kbd> or <kbd>Esc</kbd> pauses.",
  ],
});

let settings = {
  mode: shell.pref("mode", "bot"),
  level: shell.pref("level", "normal"),
  target: shell.pref("target", "7"),
};
let current = null; // settings of the match being played
let match = createMatch();
let phase = "setup"; // setup | playing | paused | over
let leftover = 0;
const keys = new Set();
const pointerTargets = { left: null, right: null };

// ---------- Drawing ----------
const { canvas, render } = createCanvas(shell.stage, COURT.width, COURT.height, (ctx) => {
  ctx.fillStyle = "#4b4840";
  for (let y = 8; y < COURT.height; y += 34) ctx.fillRect(COURT.width / 2 - 4, y, 8, 18);
  const top = (paddle) => paddle.y - PADDLE.height / 2;
  ctx.fillStyle = "#f4efe2";
  ctx.fillRect(PADDLE.inset, top(match.left), PADDLE.width, PADDLE.height);
  ctx.fillStyle = "#f0704f";
  ctx.fillRect(COURT.width - PADDLE.inset - PADDLE.width, top(match.right), PADDLE.width, PADDLE.height);
  ctx.fillStyle = "#e9b440";
  ctx.fillRect(match.ball.x - BALL.size / 2, match.ball.y - BALL.size / 2, BALL.size, BALL.size);
});

// ---------- Input ----------
addEventListener("keydown", (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (!["w", "s", "ArrowUp", "ArrowDown"].includes(key) || phase !== "playing" || isTypingTarget(event.target)) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  keys.add(key);
  const isArrow = key.startsWith("Arrow");
  pointerTargets[isArrow && current.mode === "pvp" ? "right" : "left"] = null; // keys take over from the mouse
});
addEventListener("keyup", (event) => keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));

const onPointer = (event) => {
  if (phase !== "playing") return;
  const box = canvas.getBoundingClientRect();
  if (!box.height) return; // not laid out, e.g. in a hidden tab
  const y = ((event.clientY - box.top) / box.height) * COURT.height;
  const onRight = event.clientX - box.left > box.width / 2;
  if (current.mode === "bot") pointerTargets.left = y;
  // With two players a mouse only counts while pressed, so it can't fight the keys.
  else if (event.pointerType !== "mouse" || event.buttons) pointerTargets[onRight ? "right" : "left"] = y;
};
canvas.addEventListener("pointerdown", onPointer);
canvas.addEventListener("pointermove", onPointer);

const axis = (up, down) => up.some((k) => keys.has(k)) * -1 + down.some((k) => keys.has(k)) * 1;
function inputFor(side) {
  if (pointerTargets[side] !== null) return { target: pointerTargets[side] };
  if (current.mode === "bot") return { direction: axis(["w", "ArrowUp"], ["s", "ArrowDown"]) };
  return { direction: side === "left" ? axis(["w"], ["s"]) : axis(["ArrowUp"], ["ArrowDown"]) };
}

// ---------- Game loop ----------
const loop = createLoop((elapsed) => {
  leftover += elapsed;
  while (leftover >= STEP && phase === "playing") {
    leftover -= STEP;
    movePaddle(match.left, inputFor("left"), STEP, pointerTargets.left === null ? PADDLE.speed : 1400);
    if (current.mode === "bot") {
      movePaddle(match.right, { target: computerTarget(match, current.level) }, STEP, levels[current.level].speed);
    } else {
      movePaddle(match.right, inputFor("right"), STEP, pointerTargets.right === null ? PADDLE.speed : 1400);
    }
    handle(step(match, STEP));
  }
  render();
});

function handle(event) {
  if (event === "hit") play([[440, 0.05]]);
  else if (event === "wall") play([[260, 0.04]]);
  else if (event === "left" || event === "right") {
    updateScore();
    shell.announce(`${match.left.score} to ${match.right.score}`);
    if (match[event].score >= Number(current.target)) finish(event);
    else play([[event === "left" ? 620 : 200, 0.18]]);
  }
}

function finish(winner) {
  phase = "over";
  loop.stop();
  const versusBot = current.mode === "bot";
  const youWon = winner === "left";
  updateStats("pong", (stats) => {
    if (!versusBot) { stats.localGames = (stats.localGames ?? 0) + 1; return; }
    if (youWon) {
      stats.wins = (stats.wins ?? 0) + 1;
      stats.streak = (stats.streak ?? 0) + 1;
      stats.bestStreak = Math.max(stats.bestStreak ?? 0, stats.streak);
    } else {
      stats.losses = (stats.losses ?? 0) + 1;
      stats.streak = 0;
    }
  });
  if (versusBot && !youWon) cues.lose(); else cues.win();
  const title = versusBot ? (youWon ? "You win" : "Computer wins") : `${youWon ? "Left" : "Right"} player wins`;
  shell.announce(title);
  shell.overlay.show({
    title,
    text: `${match.left.score} to ${match.right.score}`,
    actions: [["Play again", () => start(current)], ["Change settings", showSetup]],
  });
  updatePanel();
}

// ---------- Flow ----------
function start(chosen) {
  current = { ...chosen };
  match = createMatch();
  updateScore();
  resume();
}

function resume() {
  shell.overlay.hide();
  phase = "playing";
  leftover = 0;
  keys.clear();
  pointerTargets.left = pointerTargets.right = null;
  updatePanel();
  loop.start();
}

function pause() {
  if (phase !== "playing") return;
  phase = "paused";
  loop.stop();
  updatePanel();
  shell.overlay.show({
    title: "Paused",
    actions: [["Keep playing", resume], ["Restart", () => start(current)], ["Change settings", showSetup]],
  });
}
const togglePause = () => (phase === "paused" ? resume() : pause());
bindPause({ toggle: togglePause, pause });

function showSetup() {
  phase = "setup";
  loop.stop();
  const change = (name) => (value) => {
    settings = { ...settings, [name]: value };
    shell.setPref(name, value);
    level.setDisabled(settings.mode !== "bot");
  };
  const level = choice({
    label: "Computer", name: "level", value: settings.level, onChange: change("level"),
    options: [["easy", "Easy"], ["normal", "Normal"], ["hard", "Hard"]],
  });
  level.setDisabled(settings.mode !== "bot");
  shell.overlay.show({
    title: "New match",
    tone: "setup",
    body: h("div", {},
      choice({
        label: "Players", name: "mode", value: settings.mode, onChange: change("mode"),
        options: [["bot", "One"], ["pvp", "Two, same screen"]],
      }).element,
      level.element,
      choice({
        label: "First to", name: "target", value: settings.target, onChange: change("target"),
        options: [["5", "5"], ["7", "7"], ["11", "11"]],
      }).element),
    actions: [["Start match", () => start(settings)]],
  });
  updatePanel();
}

// ---------- Panel ----------
let score = scoreboard([]);
const note = h("p", { class: "hud-note" });
const pauseButton = button("Pause", togglePause);
const restartButton = button("Restart", () => start(current));

function updateScore() {
  score.set("left", match.left.score);
  score.set("right", match.right.score);
}

function updatePanel() {
  const versusBot = (current ?? settings).mode === "bot";
  const fresh = scoreboard([
    { key: "left", label: versusBot ? "You" : "Left", value: match.left.score },
    { key: "right", label: versusBot ? "Computer" : "Right", value: match.right.score },
  ]);
  score.element.replaceWith(fresh.element);
  score = fresh;
  const { bestStreak } = getStats("pong");
  note.textContent = [current && `First to ${current.target}.`, versusBot && bestStreak && `Best winning streak: ${bestStreak}.`].filter(Boolean).join(" ");
  pauseButton.disabled = phase !== "playing" && phase !== "paused";
  pauseButton.textContent = phase === "paused" ? "Keep playing" : "Pause";
  restartButton.disabled = current === null || phase === "setup";
}

shell.hud.append(score.element, note);
shell.panel.append(h("div", { class: "btn-row" }, pauseButton, restartButton, button("New match", showSetup)));
showSetup();
