/**
 * Chess rules and bot. Ported from the original Web Chess Game (script.js):
 * same move generation, same minimax, same function names, but working on a
 * state object instead of page globals so it can be tested and undone safely.
 *
 * state = { board, currentPlayer, castlingRights, lastPawnMove, quietMoves }
 *   board          8x8 array, "" for empty, upper case for white
 *   lastPawnMove   { col, player } right after a two-square pawn move, else null
 *   quietMoves     moves by either side since the last capture or pawn move
 */

const isWhitePiece = (piece) => /[A-Z]/.test(piece);
const colorOf = (piece) => (isWhitePiece(piece) ? "white" : "black");
export const opponentOf = (color) => (color === "white" ? "black" : "white");

export function createState() {
  return {
    board: [
      ["r", "n", "b", "q", "k", "b", "n", "r"],
      ["p", "p", "p", "p", "p", "p", "p", "p"],
      ["", "", "", "", "", "", "", ""],
      ["", "", "", "", "", "", "", ""],
      ["", "", "", "", "", "", "", ""],
      ["", "", "", "", "", "", "", ""],
      ["P", "P", "P", "P", "P", "P", "P", "P"],
      ["R", "N", "B", "Q", "K", "B", "N", "R"],
    ],
    currentPlayer: "white",
    castlingRights: {
      white: { kingMoved: false, rookAMoved: false, rookHMoved: false },
      black: { kingMoved: false, rookAMoved: false, rookHMoved: false },
    },
    lastPawnMove: null,
    quietMoves: 0,
  };
}

// ==================== Moves ====================

export function isPromotion(state, fromRow, fromCol, toRow) {
  return state.board[fromRow][fromCol].toLowerCase() === "p" && (toRow === 0 || toRow === 7);
}

/** Returns the state after a move. Never changes the state it was given. */
export function movePiece(state, fromRow, fromCol, toRow, toCol, promotion = "Q") {
  const board = state.board.map((row) => row.slice());
  const movingPiece = board[fromRow][fromCol];
  const color = colorOf(movingPiece);
  const type = movingPiece.toLowerCase();
  const rights = { ...state.castlingRights[color] };
  const castlingRights = { ...state.castlingRights, [color]: rights };
  const isCapture = !!board[toRow][toCol];
  let lastPawnMove = null;

  // A rook taken in its corner is gone for good: another rook there can't castle.
  if (isCapture && (toCol === 0 || toCol === 7) && toRow === (color === "white" ? 0 : 7)) {
    const rival = opponentOf(color);
    castlingRights[rival] = { ...castlingRights[rival], [toCol === 0 ? "rookAMoved" : "rookHMoved"]: true };
  }

  if (type === "k") {
    rights.kingMoved = true;
    // Castling: bring the rook across
    if (Math.abs(toCol - fromCol) === 2) {
      const rookFromCol = toCol > fromCol ? 7 : 0;
      board[toRow][(fromCol + toCol) / 2] = board[toRow][rookFromCol];
      board[toRow][rookFromCol] = "";
    }
  }
  if (type === "r" && fromRow === (color === "white" ? 7 : 0)) {
    if (fromCol === 0) rights.rookAMoved = true;
    if (fromCol === 7) rights.rookHMoved = true;
  }
  if (type === "p") {
    // En passant: a diagonal step onto an empty square takes the pawn beside it
    if (fromCol !== toCol && !board[toRow][toCol]) board[fromRow][toCol] = "";
    if (Math.abs(toRow - fromRow) === 2) lastPawnMove = { col: toCol, player: color };
  }

  board[toRow][toCol] = movingPiece;
  board[fromRow][fromCol] = "";
  if (type === "p" && (toRow === 0 || toRow === 7)) {
    board[toRow][toCol] = color === "white" ? promotion.toUpperCase() : promotion.toLowerCase();
  }

  return {
    board,
    currentPlayer: opponentOf(color),
    castlingRights,
    lastPawnMove,
    quietMoves: isCapture || type === "p" ? 0 : state.quietMoves + 1,
  };
}

const directions = {
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  q: [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]],
  k: [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]],
  n: [[2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1]],
};

/** How a piece moves, before asking whether its own king ends up in check. */
export function getLegalMoves(state, row, col) {
  const { board, lastPawnMove } = state;
  const moves = [];
  if (!board[row][col]) return moves;

  const isWhite = isWhitePiece(board[row][col]);
  const piece = board[row][col].toLowerCase();

  if (piece === "n" || piece === "k") {
    for (const [dr, dc] of directions[piece]) {
      const r = row + dr, c = col + dc;
      if (r < 0 || r > 7 || c < 0 || c > 7) continue;
      const target = board[r][c];
      if (!target || isWhite !== isWhitePiece(target)) moves.push({ row: r, col: c });
    }
    // Castling is added in getSafeLegalMoves, to prevent infinite recursion
    return moves;
  }

  if (piece === "p") {
    const dir = isWhite ? -1 : 1;
    const startRow = isWhite ? 6 : 1;

    if (!board[row + dir][col]) {
      moves.push({ row: row + dir, col });
      if (row === startRow && !board[row + 2 * dir][col]) moves.push({ row: row + 2 * dir, col });
    }
    for (const offset of [-1, 1]) {
      const c = col + offset;
      if (c < 0 || c > 7) continue;
      const target = board[row + dir][c];
      if (target && isWhite !== isWhitePiece(target)) moves.push({ row: row + dir, col: c });
    }
    if (lastPawnMove && Math.abs(lastPawnMove.col - col) === 1 && row === (isWhite ? 3 : 4)
        && lastPawnMove.player !== (isWhite ? "white" : "black")) {
      moves.push({ row: row + dir, col: lastPawnMove.col });
    }
    return moves;
  }

  // Rooks, bishops, queens
  for (const [dr, dc] of directions[piece]) {
    for (let step = 1; step < 8; step++) {
      const r = row + dr * step, c = col + dc * step;
      if (r < 0 || r > 7 || c < 0 || c > 7) break;
      const target = board[r][c];
      if (!target) {
        moves.push({ row: r, col: c });
      } else {
        if (isWhite !== isWhitePiece(target)) moves.push({ row: r, col: c });
        break;
      }
    }
  }
  return moves;
}

/** Fully legal moves: the piece's moves that don't leave its own king in check. */
export function getSafeLegalMoves(state, row, col) {
  const piece = state.board[row][col];
  if (!piece) return [];
  const color = colorOf(piece);
  const legal = getLegalMoves(state, row, col)
    .filter((move) => !isKingInCheck(movePiece(state, row, col, move.row, move.col), color));
  if (piece.toLowerCase() === "k") legal.push(...getCastlingMovesValidated(state, row, col));
  return legal;
}

/** Why the king can't castle with the rook on rookCol (0 or 7). Null if it can. */
export function castlingProblem(state, color, rookCol) {
  const { board } = state;
  const row = color === "white" ? 7 : 0;
  const rights = state.castlingRights[color];
  if (rights.kingMoved) return "You can't castle: your king has already moved";
  if (rights[rookCol === 0 ? "rookAMoved" : "rookHMoved"] || board[row][rookCol] !== (color === "white" ? "R" : "r")) {
    return "You can't castle with that rook: it has already moved";
  }
  const between = rookCol === 0 ? [1, 2, 3] : [5, 6];
  if (between.some((col) => board[row][col])) return "You can't castle yet: there are pieces in between";
  if (isKingInCheck(state, color)) return "You can't castle while in check";
  const isSafe = (toCol) => {
    // Step the king alone, one square at a time, so no rook moves with it.
    const stepped = board.map((r) => r.slice());
    stepped[row][toCol] = stepped[row][4];
    stepped[row][4] = "";
    return !isKingInCheck({ ...state, board: stepped }, color);
  };
  if (!(rookCol === 0 ? [3, 2] : [5, 6]).every(isSafe)) return "You can't castle: your king would cross an attacked square";
  return null;
}

function getCastlingMovesValidated(state, row, col) {
  const color = colorOf(state.board[row][col]);
  return [[7, 6], [0, 2]]
    .filter(([rookCol]) => castlingProblem(state, color, rookCol) === null)
    .map(([, kingCol]) => ({ row, col: kingCol }));
}

/** True for a pawn's diagonal step onto an empty square. */
export function isEnPassant(state, fromRow, fromCol, toRow, toCol) {
  return state.board[fromRow][fromCol].toLowerCase() === "p" && fromCol !== toCol && !state.board[toRow][toCol];
}

/** Why a piece has no legal move, in words for the player. Null if it has one. */
export function whyStuck(state, row, col) {
  if (getSafeLegalMoves(state, row, col).length > 0) return null;
  const piece = state.board[row][col];
  if (getLegalMoves(state, row, col).length === 0) return "That piece is blocked in";
  if (piece.toLowerCase() === "k") return "Every square your king can reach is attacked";
  if (isKingInCheck(state, colorOf(piece))) return "You're in check, and that piece can't stop it";
  return "That piece is pinned: moving it would expose your king";
}

/** Every legal move for the player to move. Captures first, which helps the bot prune. */
export function allMoves(state) {
  const captures = [];
  const quiet = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const piece = state.board[row][col];
      if (!piece || colorOf(piece) !== state.currentPlayer) continue;
      for (const move of getSafeLegalMoves(state, row, col)) {
        const entry = { fromRow: row, fromCol: col, toRow: move.row, toCol: move.col };
        (state.board[move.row][move.col] ? captures : quiet).push(entry);
      }
    }
  }
  return captures.concat(quiet);
}

// ==================== Check, checkmate, stalemate ====================

export function findKing(state, color) {
  const symbol = color === "white" ? "K" : "k";
  for (let r = 0; r < 8; r++) {
    const c = state.board[r].indexOf(symbol);
    if (c !== -1) return { row: r, col: c };
  }
  return null;
}

export function isKingInCheck(state, color) {
  const king = findKing(state, color);
  if (!king) return false;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = state.board[r][c];
      if (!piece || colorOf(piece) === color) continue;
      if (getLegalMoves(state, r, c).some((m) => m.row === king.row && m.col === king.col)) return true;
    }
  }
  return false;
}

function hasLegalMove(state, color) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = state.board[r][c];
      if (piece && colorOf(piece) === color && getSafeLegalMoves(state, r, c).length > 0) return true;
    }
  }
  return false;
}

export const isCheckmate = (state, color) => isKingInCheck(state, color) && !hasLegalMove(state, color);
export const isStalemate = (state, color) => !isKingInCheck(state, color) && !hasLegalMove(state, color);

// ==================== Draws ====================

/** Neither side has the pieces to ever give checkmate. */
export function isInsufficientMaterial({ board }) {
  let knights = 0;
  const bishopSquares = new Set(); // colours of the squares the bishops stand on
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const type = board[r][c].toLowerCase();
      if (!type || type === "k") continue;
      if (type === "n") knights++;
      else if (type === "b") bishopSquares.add((r + c) % 2);
      else return false;
    }
  }
  return knights === 0 ? bishopSquares.size < 2 : knights === 1 && bishopSquares.size === 0;
}

export function hasOnlyKing(state, color) {
  return state.board.flat().every((piece) => !piece || colorOf(piece) !== color || piece.toLowerCase() === "k");
}

/** The same key means the same position: pieces, turn, castling and en passant. */
function positionKey(state) {
  const { board, currentPlayer, castlingRights, lastPawnMove } = state;
  const castling = ["white", "black"].map((color) => {
    const { kingMoved, rookAMoved, rookHMoved } = castlingRights[color];
    return `${!kingMoved && !rookAMoved}${!kingMoved && !rookHMoved}`;
  });
  // En passant only counts if a pawn can really take.
  const row = currentPlayer === "white" ? 3 : 4;
  const pawn = currentPlayer === "white" ? "P" : "p";
  const enPassant = lastPawnMove && [-1, 1].some((side) => {
    const col = lastPawnMove.col + side;
    return board[row][col] === pawn && getSafeLegalMoves(state, row, col)
      .some((m) => m.col === lastPawnMove.col && isEnPassant(state, row, col, m.row, m.col));
  });
  return [board.map((r) => r.map((p) => p || ".").join("")).join("/"), currentPlayer, castling, enPassant ? lastPawnMove.col : "-"].join(" ");
}

/** "material", "repetition", "fifty" or null. earlier = the states before this one, oldest first. */
export function drawReason(state, earlier = []) {
  if (isInsufficientMaterial(state)) return "material";
  if (state.quietMoves >= 100) return "fifty";
  // A capture or pawn move can't be undone, so only the quiet stretch can repeat.
  if (state.quietMoves >= 8) {
    const key = positionKey(state);
    const repeats = earlier.slice(-state.quietMoves).filter((s) => positionKey(s) === key).length;
    if (repeats >= 2) return "repetition";
  }
  return null;
}

// ==================== Notation ====================

export const squareName = (row, col) => "abcdefgh"[col] + (8 - row);

/** The file, rank or both, when another piece of the same kind could go there too. */
function origin(state, fromRow, fromCol, toRow, toCol) {
  const rivals = [];
  state.board.forEach((line, row) => line.forEach((piece, col) => {
    if (piece !== state.board[fromRow][fromCol] || (row === fromRow && col === fromCol)) return;
    if (getSafeLegalMoves(state, row, col).some((m) => m.row === toRow && m.col === toCol)) rivals.push({ row, col });
  }));
  if (rivals.length === 0) return "";
  if (rivals.every((r) => r.col !== fromCol)) return "abcdefgh"[fromCol];
  if (rivals.every((r) => r.row !== fromRow)) return String(8 - fromRow);
  return squareName(fromRow, fromCol);
}

/** Notation for a move, given the states before and after it. */
export function generateMoveNotation(before, after, { fromRow, fromCol, toRow, toCol, promotion }) {
  const piece = before.board[fromRow][fromCol].toLowerCase();
  const isCapture = !!before.board[toRow][toCol] || (piece === "p" && fromCol !== toCol);
  let notation;
  if (piece === "k" && Math.abs(toCol - fromCol) === 2) notation = toCol > fromCol ? "O-O" : "O-O-O";
  else if (piece === "p") notation = (isCapture ? "abcdefgh"[fromCol] + "x" : "") + squareName(toRow, toCol);
  else notation = piece.toUpperCase() + origin(before, fromRow, fromCol, toRow, toCol) + (isCapture ? "x" : "") + squareName(toRow, toCol);
  if (promotion) notation += "=" + promotion.toUpperCase();
  if (isKingInCheck(after, after.currentPlayer)) notation += hasLegalMove(after, after.currentPlayer) ? "+" : "#";
  return notation;
}

// ==================== Bot ====================

const depths = { easy: 1, medium: 2, hard: 3 };
const pieceValues = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const MATE = 1000;

/** allMoves, with one entry for each piece a pawn can become. */
const movesWithPromotions = (state) => allMoves(state).flatMap((move) =>
  (isPromotion(state, move.fromRow, move.fromCol, move.toRow)
    ? ["Q", "N", "R", "B"].map((promotion) => ({ ...move, promotion })) : [move]));

/**
 * Best move for the player to move, or null if there is none.
 * With the earlier states it also knows which moves would repeat into a draw.
 */
export function findBestMove(state, difficulty = "medium", earlier = []) {
  const depth = depths[difficulty];
  const isWhite = state.currentPlayer === "white";
  let bestScore = isWhite ? -Infinity : Infinity;
  let bestMove = null;
  const before = [...earlier, state];
  for (const move of movesWithPromotions(state)) {
    const next = movePiece(state, move.fromRow, move.fromCol, move.toRow, move.toCol, move.promotion);
    const isDraw = drawReason(next, before) && !isCheckmate(next, next.currentPlayer);
    const score = isDraw ? 0
      : minimax(next, depth - 1, isWhite ? bestScore : -Infinity, isWhite ? Infinity : bestScore);
    if (isWhite ? score > bestScore : score < bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }
  return bestMove;
}

/** Scores are from White's side: White picks the highest, Black the lowest. */
function minimax(state, depth, alpha, beta) {
  if (isInsufficientMaterial(state)) return 0;
  if (depth === 0) return evaluateBoard(state);
  const moves = movesWithPromotions(state);
  const isWhite = state.currentPlayer === "white";
  if (moves.length === 0) {
    if (!isKingInCheck(state, state.currentPlayer)) return 0; // stalemate
    return isWhite ? -MATE - depth : MATE + depth; // sooner mates score higher
  }

  let best = isWhite ? -Infinity : Infinity;
  for (const move of moves) {
    const next = movePiece(state, move.fromRow, move.fromCol, move.toRow, move.toCol, move.promotion);
    const score = minimax(next, depth - 1, alpha, beta);
    if (isWhite) {
      best = Math.max(best, score);
      alpha = Math.max(alpha, score);
    } else {
      best = Math.min(best, score);
      beta = Math.min(beta, score);
    }
    if (beta <= alpha) break;
  }
  return best;
}

export function evaluateBoard(state) {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = state.board[r][c];
      if (!piece) continue;
      const type = piece.toLowerCase();
      let value = pieceValues[type];
      // A small nudge towards the centre, so equal positions don't all look alike.
      if (type === "n" || type === "b" || type === "p") {
        value += 0.04 * (7 - Math.abs(r - 3.5) - Math.abs(c - 3.5));
      }
      score += isWhitePiece(piece) ? value : -value;
    }
  }
  const { currentPlayer } = state;
  if (isKingInCheck(state, currentPlayer)) {
    const sign = currentPlayer === "white" ? -1 : 1;
    score += sign * (hasLegalMove(state, currentPlayer) ? 0.3 : MATE);
  }
  return score;
}
