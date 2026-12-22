// Connect Four rules and bot. A board is an array of 42, row by row from the
// top: 1 (first player), 2 (second player) or 0.
export const COLUMNS = 7;
export const ROWS = 6;

export const createBoard = () => Array(COLUMNS * ROWS).fill(0);
export const other = (player) => 3 - player;

// Every way to line up four, worked out once.
const LINES = [];
for (let row = 0; row < ROWS; row++) {
  for (let col = 0; col < COLUMNS; col++) {
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const endRow = row + 3 * dr;
      const endCol = col + 3 * dc;
      if (endRow >= ROWS || endCol >= COLUMNS || endCol < 0) continue;
      LINES.push([0, 1, 2, 3].map((i) => (row + i * dr) * COLUMNS + col + i * dc));
    }
  }
}

/** Where a disc dropped in this column lands, or -1 if the column is full. */
export function landing(board, column) {
  for (let row = ROWS - 1; row >= 0; row--) {
    if (!board[row * COLUMNS + column]) return row * COLUMNS + column;
  }
  return -1;
}

/** { winner, line } once somebody has four in a row, else null. */
export function findWin(board) {
  for (const line of LINES) {
    const [a, b, c, d] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c] && board[a] === board[d]) return { winner: board[a], line };
  }
  return null;
}

export const openColumns = (board) => Array.from({ length: COLUMNS }, (_, c) => c).filter((c) => !board[c]);
export const isDraw = (board) => openColumns(board).length === 0 && !findWin(board);

const DEPTH = { easy: 1, medium: 3, hard: 7 };
const WIN = 10000;
const CENTRE_FIRST = [3, 2, 4, 1, 5, 0, 6];
const WORTH = [0, 1, 6, 30, 0];

// The lines passing through each square: only these change when a disc lands there.
const LINES_AT = Array.from({ length: COLUMNS * ROWS }, (_, i) => LINES.filter((line) => line.includes(i)));

const lineWorth = (mine, theirs) => (mine && theirs ? 0 : WORTH[mine] - WORTH[theirs]);

/**
 * Drops a disc and returns how much better the board just became for that
 * player, or WIN if it makes four in a row.
 */
function drop(board, spot, player) {
  let change = 0;
  let won = false;
  for (const line of LINES_AT[spot]) {
    let mine = 0;
    let theirs = 0;
    for (const i of line) {
      if (board[i] === player) mine++;
      else if (board[i]) theirs++;
    }
    if (mine === 3) won = true;
    change += lineWorth(mine + 1, theirs) - lineWorth(mine, theirs);
  }
  board[spot] = player;
  return won ? WIN : change;
}

/**
 * Best score the player to move can force. value is how good the board already
 * is for them: open twos and threes, for and against. Restores the board.
 */
function search(board, player, depth, alpha, beta, value) {
  if (depth === 0) return value;
  let best = -Infinity;
  for (const column of CENTRE_FIRST) {
    if (board[column]) continue;
    const spot = landing(board, column);
    const change = drop(board, spot, player);
    const score = change === WIN ? WIN + depth // sooner wins are worth more
      : -search(board, other(player), depth - 1, -beta, -alpha, -(value + change));
    board[spot] = 0;
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best === -Infinity ? 0 : best; // no columns left: a draw
}

/** easy only sees its own next move; medium looks 3 moves ahead, hard looks 7. */
export function chooseColumn(board, player, difficulty, random = Math.random) {
  const work = board.slice();
  const depth = DEPTH[difficulty];
  const value = LINES.reduce((sum, line) => {
    const mine = line.filter((i) => board[i] === player).length;
    return sum + lineWorth(mine, line.filter((i) => board[i]).length - mine);
  }, 0);

  let best = -Infinity;
  const scored = CENTRE_FIRST.filter((column) => !board[column]).map((column) => {
    const spot = landing(work, column);
    const change = drop(work, spot, player);
    // Searching from just under the best score keeps ties exact.
    const score = change === WIN ? WIN + depth
      : -search(work, other(player), depth - 1, -Infinity, 1 - best, -(value + change));
    work[spot] = 0;
    best = Math.max(best, score);
    return { column, score };
  });
  // Easy wanders: unless it can win, any column is as good as another.
  const good = difficulty === "easy" && best < WIN ? scored : scored.filter((s) => s.score === best);
  return good[Math.floor(random() * good.length)].column;
}
