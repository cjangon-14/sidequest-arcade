import { button, createShell, scoreboard } from "../../js/core/shell.js";
import { h } from "../../js/core/dom.js";
import { cues, play } from "../../js/core/sound.js";
import { getStats, updateStats } from "../../js/core/storage.js";
import { LENGTH, TRIES, keyMarks, pickWord, scoreGuess, statusOf } from "./engine.js";
import { words } from "./words.js";

const REMEMBER = 100; // how many past words to avoid repeating
const RESULT_DELAY = 1100; // time for the last row to turn over
const praise = ["Lucky!", "Brilliant", "Sharp", "Nicely done", "Got it", "Just in time"];
const markNames = { correct: "right spot", present: "wrong spot", absent: "not in the word" };

const shell = createShell("word-quest", {
  howTo: [
    "Find the hidden five-letter word in six guesses. Any five letters count as a guess.",
    "Green with a long bar: right letter, right spot. Yellow with a short bar: in the word, but somewhere else. Grey: not in the word.",
    "Type on your keyboard or tap the keys. <kbd>Enter</kbd> submits and <kbd>Backspace</kbd> deletes.",
    "Your word is saved in this browser, so you can leave and come back.",
  ],
});

let answer = "";
let guesses = [];
let typed = "";
let overlayTimer = null;

const status = () => statusOf(guesses, answer);

// ---------- Board ----------
const letters = Array.from({ length: LENGTH * TRIES }, () => h("div", { class: "letter" }));
const board = h("div", { class: "guesses", role: "img" }, letters);
const keyEls = {};
const key = (label, value = label, name = null) => {
  const element = h("button", { type: "button", class: value.length > 1 ? "wide" : "", "aria-label": name, onclick: () => { press(value); element.blur(); } }, label);
  if (value.length === 1) keyEls[value] = element;
  return element;
};
const keyboard = h("div", { class: "keys", role: "group", "aria-label": "Keyboard" },
  h("div", {}, [..."qwertyuiop"].map((l) => key(l))),
  h("div", {}, [..."asdfghjkl"].map((l) => key(l))),
  h("div", {}, key("Enter", "Enter"), [..."zxcvbnm"].map((l) => key(l)), key("⌫", "Backspace", "Delete letter")));
shell.stage.append(h("div", { class: "word-game" }, board, keyboard));

function render(freshRow = -1) {
  letters.forEach((element, i) => {
    const row = Math.floor(i / LENGTH);
    const col = i % LENGTH;
    const guess = guesses[row];
    const letter = guess ? guess[col] : row === guesses.length ? typed[col] ?? "" : "";
    element.textContent = letter;
    element.className = "letter";
    if (guess) element.classList.add(scoreGuess(guess, answer)[col]);
    else if (letter) element.classList.add("typed");
    if (row === freshRow) {
      element.classList.add("fresh");
      element.style.setProperty("--i", col);
    }
  });
  const marks = keyMarks(guesses, answer);
  for (const [letter, element] of Object.entries(keyEls)) {
    element.className = marks[letter] ?? "";
    element.setAttribute("aria-label", marks[letter] ? `${letter}, ${markNames[marks[letter]]}` : letter);
  }
  board.setAttribute("aria-label", guesses.length
    ? guesses.map((g, i) => `Guess ${i + 1}: ${describe(g)}`).join(". ")
    : "No guesses yet");
  updateScore();
}

const describe = (guess) => scoreGuess(guess, answer).map((mark, i) => `${guess[i]} ${markNames[mark]}`).join(", ");

// ---------- Play ----------
function press(value) {
  if (status() !== "playing") return;
  if (value === "Enter") { submit(); return; }
  if (value === "Backspace") typed = typed.slice(0, -1);
  else if (typed.length < LENGTH) typed += value;
  else return;
  play([[value === "Backspace" ? 300 : 460, 0.03]], { volume: 0.04 });
  render();
}

function submit() {
  if (typed.length < LENGTH) {
    board.classList.remove("shake");
    void board.offsetWidth; // restart the animation
    board.classList.add("shake");
    shell.announce("Five letters needed");
    return;
  }
  guesses.push(typed);
  typed = "";
  const guess = guesses.at(-1);
  render(guesses.length - 1);
  save();
  shell.announce(describe(guess));
  play(scoreGuess(guess, answer).map((mark) => [{ correct: 660, present: 440, absent: 260 }[mark], 0.08]));
  if (status() !== "playing") finish();
}

function finish() {
  const won = status() === "won";
  updateStats("word-quest", (stats) => {
    const result = won ? "wins" : "losses";
    stats[result] = (stats[result] ?? 0) + 1;
    stats.streak = won ? (stats.streak ?? 0) + 1 : 0;
    stats.bestStreak = Math.max(stats.bestStreak ?? 0, stats.streak);
  });
  updateScore();
  overlayTimer = setTimeout(() => {
    if (won) cues.win(); else cues.lose();
    showResult();
  }, RESULT_DELAY);
}

function showResult() {
  const won = status() === "won";
  const title = won ? praise[guesses.length - 1] : "Out of guesses";
  const text = won ? `${answer.toUpperCase()} in ${guesses.length} ${guesses.length === 1 ? "guess" : "guesses"}.` : `The word was ${answer.toUpperCase()}.`;
  shell.announce(`${title}. ${text}`);
  shell.overlay.show({ title, text, actions: [["Next word", nextWord], ["Look at the board", () => shell.overlay.hide()]] });
}

function nextWord() {
  clearTimeout(overlayTimer);
  shell.overlay.hide();
  const recent = shell.pref("recent", []);
  answer = pickWord(words, recent);
  shell.setPref("recent", [...recent, answer].slice(-REMEMBER));
  guesses = [];
  typed = "";
  render();
  save();
}

const save = () => shell.setPref("saved", { answer, guesses });

addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || shell.overlay.open) return;
  const letter = event.key.toLowerCase();
  if (/^[a-z]$/.test(letter)) press(letter);
  else if (event.key === "Backspace") press("Backspace");
  // Enter on a focused button should press that button instead.
  else if (event.key === "Enter" && !(event.target instanceof HTMLElement && event.target.closest("button, a, summary"))) press("Enter");
});

// ---------- Panel ----------
const score = scoreboard([{ key: "wins", label: "Found" }, { key: "streak", label: "Streak" }, { key: "best", label: "Best streak" }]);
const skipButton = button("Give up", () => {
  if (status() === "playing") giveUp();
  else nextWord();
});

/** Giving up counts as a loss, then deals a new word behind the answer. */
function giveUp() {
  updateStats("word-quest", (stats) => { stats.losses = (stats.losses ?? 0) + 1; stats.streak = 0; });
  cues.lose();
  const word = answer.toUpperCase();
  nextWord();
  shell.overlay.show({ title: "Fair enough", text: `The word was ${word}.`, actions: [["Next word", () => shell.overlay.hide()]] });
}

function updateScore() {
  const stats = getStats("word-quest");
  score.set("wins", stats.wins ?? 0);
  score.set("streak", stats.streak ?? 0);
  score.set("best", stats.bestStreak ?? 0);
  skipButton.textContent = status() === "playing" ? "Give up" : "Next word";
}

shell.hud.append(score.element);
shell.panel.append(h("div", { class: "btn-row" }, skipButton));

const saved = shell.pref("saved", null);
if (words.includes(saved?.answer) && Array.isArray(saved.guesses)) {
  ({ answer, guesses } = saved);
  if (status() === "playing") render(); else nextWord();
} else nextWord();
