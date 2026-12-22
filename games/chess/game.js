import { button, choice, createShell, panelGroup, scoreboard } from "../../js/core/shell.js";
import { h } from "../../js/core/dom.js";
import { play, cues } from "../../js/core/sound.js";
import { updateStats } from "../../js/core/storage.js";
import * as chess from "./engine.js";
import { isWhitePiece, pieceName, pieceSvg } from "./pieces.js";

const PLAYER_COLOR = "white"; // against the bot, you are always White
const TURN_SECONDS = 30;
const BOT_DELAY = 500;

const shell = createShell("chess", {
  howTo: [
    "Tap a piece, then tap where it should go. Or drag it there.",
    "Squares mark legal moves. A red frame marks a capture.",
    "Castling: move the king two squares, or pick the king and then the rook. Neither may have moved, nothing can stand between them, and the king can't be in check or cross an attacked square.",
    "En passant: when a pawn lands beside yours with a two-square move, you can take it diagonally as if it had moved one. Only on the very next turn.",
    "Pawns that reach the far side become the piece you choose.",
    "It's a draw by stalemate, when a position comes up three times, after 50 moves each without a capture or pawn move, or when neither side can checkmate.",
    "With the keyboard: arrow keys move around the board, <kbd>Enter</kbd> selects and moves.",
  ],
});

const sounds = {
  move: () => play([[600, 0.1]], { type: "sine", volume: 0.25 }),
  capture: () => play([[800, 0.15]], { type: "sine", volume: 0.25 }),
  check: () => play([[1000, 0.2]], { type: "sine", volume: 0.25 }),
};

const drawTexts = {
  material: ["Draw", "Neither side has enough pieces left to checkmate."],
  repetition: ["Draw by repetition", "The same position came up three times."],
  fifty: ["Draw by the 50-move rule", "50 moves each without a capture or a pawn move."],
};

const capital = (text) => text[0].toUpperCase() + text.slice(1);

// ==================== Game state ====================
let settings = {
  mode: shell.pref("mode", "bot"),
  difficulty: shell.pref("difficulty", "medium"),
  timer: shell.pref("timer", "on"),
};
let game = null; // settings of the game being played; null before the first one
let state = chess.createState();
let history = []; // [{ state, notation, move }], state = position before the move
let selected = null;
let highlights = [];
let hint = ""; // why the piece just picked can't do what was asked
let ended = false;
let recorded = false;
let secondsLeft = TURN_SECONDS;
let clock = null;
let botTimeout = null;

const isBotTurn = () => game?.mode === "bot" && state.currentPlayer !== PLAYER_COLOR;
const canPlay = () => game !== null && !ended && !isBotTurn() && !shell.overlay.open;
const isOwnPiece = (row, col) => {
  const piece = state.board[row][col];
  return !!piece && isWhitePiece(piece) === (state.currentPlayer === "white");
};

// ==================== Board ====================
const squares = [];
const boardEl = h("div", { class: "chessboard", role: "group", "aria-label": "Chess board" });
for (let row = 0; row < 8; row++) {
  for (let col = 0; col < 8; col++) {
    const coord = (row === 7 ? "abcdefgh"[col] : "") + (col === 0 ? 8 - row : "");
    const square = h("button", {
      type: "button",
      tabindex: row === 6 && col === 4 ? 0 : -1,
      dataset: { row, col, coord },
      onclick: () => onSquareClick(row, col),
      onpointerdown: (event) => onPointerDown(event, row, col),
    });
    squares.push(square);
    boardEl.append(square);
  }
}
const squareAt = (row, col) => squares[row * 8 + col];

boardEl.addEventListener("keydown", (event) => {
  const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
  const from = event.target.closest(".square");
  if (!step || !from) return;
  event.preventDefault();
  const row = Math.min(7, Math.max(0, Number(from.dataset.row) + step[0]));
  const col = Math.min(7, Math.max(0, Number(from.dataset.col) + step[1]));
  from.tabIndex = -1;
  squareAt(row, col).tabIndex = 0;
  squareAt(row, col).focus();
});

function renderBoard() {
  const king = chess.isKingInCheck(state, state.currentPlayer) ? chess.findKing(state, state.currentPlayer) : null;
  const last = history.at(-1)?.move;
  const playable = canPlay();
  for (const square of squares) {
    const row = Number(square.dataset.row);
    const col = Number(square.dataset.col);
    const piece = state.board[row][col];
    const target = highlights.some((m) => m.row === row && m.col === col);
    const classes = ["square", (row + col) % 2 ? "dark" : "light"];
    if (playable && isOwnPiece(row, col)) classes.push("movable");
    if (last && ((last.fromRow === row && last.fromCol === col) || (last.toRow === row && last.toCol === col))) classes.push("last");
    if (selected?.row === row && selected?.col === col) classes.push("selected");
    const captures = target && (piece || chess.isEnPassant(state, selected.row, selected.col, row, col));
    if (target) classes.push(captures ? "capture" : "highlight");
    if (king?.row === row && king?.col === col) classes.push("check");
    square.className = classes.join(" ");
    if (square.dataset.piece !== piece) {
      square.dataset.piece = piece;
      square.innerHTML = piece ? pieceSvg(piece) : "";
    }
    square.setAttribute("aria-label",
      `${chess.squareName(row, col)}, ${piece ? pieceName(piece) : "empty"}${target ? ", legal move" : ""}`);
  }
  undoButton.disabled = history.length === 0;
}

// ==================== Input: click, keyboard and drag ====================
function select(row, col) {
  selected = { row, col };
  highlights = chess.getSafeLegalMoves(state, row, col);
  setHint(chess.whyStuck(state, row, col));
}

function setHint(text) {
  hint = text ?? "";
  if (hint) shell.announce(hint);
  renderStatus();
}

const isLegalTarget = ({ row, col }) => highlights.some((m) => m.row === row && m.col === col);

/** With the king picked, its own rook in the corner means "castle that way". */
function castlingRook(row, col) {
  if (!selected || !isOwnPiece(row, col)) return false;
  const isKing = state.board[selected.row][selected.col].toLowerCase() === "k";
  const homeRow = state.currentPlayer === "white" ? 7 : 0;
  return isKing && row === homeRow && (col === 0 || col === 7) && state.board[row][col].toLowerCase() === "r";
}
const castlingTarget = (row, col) =>
  (castlingRook(row, col) && !chess.castlingProblem(state, state.currentPlayer, col) ? { row, col: col === 0 ? 2 : 6 } : { row, col });

function deselect() {
  hint = "";
  selected = null;
  highlights = [];
}

let drag = null;
let ignoreClick = false;

function onSquareClick(row, col) {
  if (ignoreClick) { ignoreClick = false; return; }
  if (!canPlay()) return;
  const to = castlingTarget(row, col);
  if (selected && isLegalTarget(to)) {
    tryMove(selected, to);
    return;
  }
  const problem = castlingRook(row, col) ? chess.castlingProblem(state, state.currentPlayer, col) : null;
  const same = selected?.row === row && selected?.col === col;
  if (!same && isOwnPiece(row, col)) select(row, col);
  else deselect();
  if (problem) setHint(problem);
  renderStatus();
  renderBoard();
}

function onPointerDown(event, row, col) {
  ignoreClick = false;
  if (event.button !== 0 || !canPlay() || !isOwnPiece(row, col)) return;
  // Touch pointers are captured by the square they start on; let go so drops land.
  if (event.target.hasPointerCapture?.(event.pointerId)) event.target.releasePointerCapture(event.pointerId);
  drag = { id: event.pointerId, row, col, x: event.clientX, y: event.clientY, ghost: null };
}

addEventListener("pointermove", (event) => {
  if (!drag || event.pointerId !== drag.id) return;
  if (!drag.ghost) {
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
    if (!canPlay()) { drag = null; return; }
    select(drag.row, drag.col);
    renderBoard();
    const from = squareAt(drag.row, drag.col);
    const size = from.getBoundingClientRect().width;
    drag.ghost = h("div", { class: "drag-ghost", style: `width:${size}px;height:${size}px`, html: pieceSvg(state.board[drag.row][drag.col]) });
    document.body.append(drag.ghost);
    from.classList.add("dragging");
  }
  drag.ghost.style.left = `${event.clientX}px`;
  drag.ghost.style.top = `${event.clientY}px`;
});

function endDrag(event, dropped) {
  if (!drag || event.pointerId !== drag.id) return;
  const { ghost, row, col } = drag;
  drag = null;
  if (!ghost) return; // it was a click
  ghost.remove();
  ignoreClick = true;
  setTimeout(() => { ignoreClick = false; });
  const target = dropped && document.elementFromPoint(event.clientX, event.clientY)?.closest(".square");
  const at = target && [Number(target.dataset.row), Number(target.dataset.col)];
  const to = at && castlingTarget(...at);
  if (to && canPlay() && isLegalTarget(to)) {
    tryMove({ row, col }, to);
  } else {
    const problem = at && castlingRook(...at) ? chess.castlingProblem(state, state.currentPlayer, at[1]) : hint;
    deselect();
    setHint(problem); // keep the reason on screen after the piece snaps back
    renderBoard();
  }
}
addEventListener("pointerup", (event) => endDrag(event, true));
addEventListener("pointercancel", (event) => endDrag(event, false));

/** Plays a move by the person at the board, asking about promotion first. */
function tryMove(from, to) {
  const move = { fromRow: from.row, fromCol: from.col, toRow: to.row, toCol: to.col };
  if (!chess.isPromotion(state, from.row, from.col, to.row)) {
    executeMove(move);
    return;
  }
  const isWhite = state.currentPlayer === "white";
  shell.overlay.show({
    title: "Promote your pawn",
    body: h("div", { class: "promotion" }, ["Q", "R", "B", "N"].map((letter) => {
      const piece = isWhite ? letter : letter.toLowerCase();
      return h("button", {
        type: "button",
        "aria-label": pieceName(piece),
        html: pieceSvg(piece),
        onclick: () => { shell.overlay.hide(); executeMove({ ...move, promotion: letter }); },
      });
    })),
    actions: [["Cancel", () => { shell.overlay.hide(); deselect(); renderBoard(); }, "btn-ghost"]],
  });
  shell.stage.querySelector(".promotion button").focus();
}

// ==================== Moves ====================
function executeMove(move) {
  const before = state;
  const isCapture = !!before.board[move.toRow][move.toCol] || (before.board[move.fromRow][move.fromCol].toLowerCase() === "p" && move.fromCol !== move.toCol);
  state = chess.movePiece(before, move.fromRow, move.fromCol, move.toRow, move.toCol, move.promotion);
  const notation = chess.generateMoveNotation(before, state, move);
  history.push({ state: before, notation, move });
  deselect();

  if (chess.isKingInCheck(state, state.currentPlayer)) sounds.check();
  else if (isCapture) sounds.capture();
  else sounds.move();
  shell.announce(`${capital(before.currentPlayer)} plays ${notation}`);

  afterChange();
}

/** Everything that follows a new position: status, clock, bot, render. */
function afterChange() {
  clearTimeout(botTimeout);
  stopClock();
  const { currentPlayer } = state;
  const draw = chess.drawReason(state, history.map((entry) => entry.state));
  if (chess.isCheckmate(state, currentPlayer)) {
    finish("Checkmate", chess.opponentOf(currentPlayer));
  } else if (chess.isStalemate(state, currentPlayer)) {
    finish("Stalemate", null, "Nobody can move, nobody wins. It's a draw.");
  } else if (draw) {
    finish(drawTexts[draw][0], null, drawTexts[draw][1]);
  } else {
    startClock();
    if (isBotTurn()) botTimeout = setTimeout(makeBotMove, BOT_DELAY);
  }
  renderStatus();
  renderHistory();
  renderBoard();
}

function makeBotMove() {
  if (ended || !isBotTurn()) return;
  const move = chess.findBestMove(state, game.difficulty, history.map((entry) => entry.state));
  if (move) executeMove(move);
}

function finish(reason, winner, drawText = "") {
  ended = true;
  stopClock();
  clearTimeout(botTimeout);
  const versusBot = game.mode === "bot";
  const youWon = winner === PLAYER_COLOR;

  if (!recorded) { // taking a move back and finishing again doesn't count twice
    recorded = true;
    updateStats("chess", (stats) => {
      if (!versusBot) stats.localGames = (stats.localGames ?? 0) + 1;
      else {
        const key = winner === null ? "draws" : youWon ? "wins" : "losses";
        stats[key] = (stats[key] ?? 0) + 1;
      }
    });
  }

  if (winner === null) cues.draw();
  else if (versusBot && !youWon) cues.lose();
  else cues.win();

  const text = winner === null ? drawText
    : versusBot ? (youWon ? "You beat the bot." : "The bot takes this one.")
      : `${capital(winner)} wins the game.`;
  shell.announce(`${reason}. ${text}`);
  shell.overlay.show({
    title: reason,
    text,
    actions: [["Play again", () => startGame(game)], ["Look at the board", () => { shell.overlay.hide(); renderBoard(); }], ["Change settings", showSetup]],
  });
}

function undoMove() {
  if (history.length === 0) return;
  // Against the bot, go back to your own last turn, not the bot's.
  do state = history.pop().state;
  while (game.mode === "bot" && state.currentPlayer !== PLAYER_COLOR && history.length > 0);
  ended = false;
  deselect();
  shell.overlay.hide();
  shell.announce("Move taken back");
  afterChange();
}

// ==================== Turn clock ====================
function startClock() {
  secondsLeft = TURN_SECONDS;
  if (game.timer !== "on") return;
  clock = setInterval(() => {
    secondsLeft--;
    if (secondsLeft <= 0) {
      deselect();
      const rival = chess.opponentOf(state.currentPlayer);
      // A lone king can't win, not even on time.
      if (chess.hasOnlyKing(state, rival)) finish("Out of time", null, "But a lone king can't win, so it's a draw.");
      else finish("Out of time", rival);
      renderBoard();
    }
    renderStatus();
  }, 1000);
}

function stopClock() {
  clearInterval(clock);
}

// ==================== Panel ====================
const turnEl = h("p", { class: "turn" });
const score = scoreboard([{ key: "time", label: "Seconds left" }, { key: "moves", label: "Moves" }]);
const noteEl = h("p", { class: "hud-note" });
const historyEl = h("div", { class: "move-history", tabindex: 0, role: "region", "aria-label": "Move history" });
const undoButton = button("Undo", undoMove);

function renderStatus() {
  const { currentPlayer } = state;
  turnEl.className = `turn ${currentPlayer}`;
  turnEl.textContent = ended ? "Game over" : isBotTurn() ? "Bot is thinking" : `${capital(currentPlayer)} to move`;
  const timed = game?.timer === "on";
  score.set("time", timed ? Math.max(0, secondsLeft) : "–");
  score.element.querySelector("dd").classList.toggle("warning", timed && secondsLeft <= 10);
  score.set("moves", history.length);
  noteEl.textContent = hint && !ended ? hint : !ended && chess.isKingInCheck(state, currentPlayer) ? "Check!"
    : game ? (game.mode === "bot" ? `You're White, against the ${game.difficulty} bot` : "Two players, one board") : "";
}

function renderHistory() {
  if (history.length === 0) {
    historyEl.replaceChildren(h("span", { class: "empty" }, "No moves yet"));
    return;
  }
  historyEl.replaceChildren(...history.flatMap(({ notation }, i) => [
    i % 2 === 0 && h("span", { class: "number" }, `${i / 2 + 1}.`),
    h("span", {}, notation),
  ]).filter(Boolean));
  historyEl.scrollTop = historyEl.scrollHeight;
}

// ==================== Starting a game ====================
function startGame(chosen) {
  game = { ...chosen };
  state = chess.createState();
  history = [];
  ended = false;
  recorded = false;
  deselect();
  shell.overlay.hide();
  afterChange();
}

function showSetup() {
  // Setting up a new game doesn't throw away the current one until you start.
  const change = (name) => (value) => {
    settings = { ...settings, [name]: value };
    shell.setPref(name, value);
    difficulty.setDisabled(settings.mode !== "bot");
  };
  const difficulty = choice({
    label: "Bot strength", name: "difficulty", value: settings.difficulty, onChange: change("difficulty"),
    options: [["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]],
  });
  difficulty.setDisabled(settings.mode !== "bot");
  deselect();
  renderBoard();
  shell.overlay.show({
    title: "New game",
    tone: "setup",
    body: h("div", {},
      choice({
        label: "Opponent", name: "mode", value: settings.mode, onChange: change("mode"),
        options: [["bot", "Bot"], ["pvp", "Friend, same screen"]],
      }).element,
      difficulty.element,
      choice({
        label: "Time per turn", name: "timer", value: settings.timer, onChange: change("timer"),
        options: [["on", `${TURN_SECONDS} seconds`], ["off", "No limit"]],
      }).element),
    actions: [
      ["Start game", () => startGame(settings)],
      ...(game && !ended ? [["Keep playing", () => { shell.overlay.hide(); renderBoard(); }]] : []),
    ],
  });
}

shell.stage.append(boardEl);
shell.hud.append(turnEl, score.element, noteEl);
shell.panel.append(
  h("div", { class: "btn-row" }, button("New game", showSetup), undoButton),
  panelGroup("Moves", historyEl),
);
renderStatus();
renderHistory();
showSetup();
