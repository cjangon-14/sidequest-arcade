// Tic-Tac-Toe rules and bot. A board is an array of 9: "X", "O" or null.
export const createBoard = () => Array(9).fill(null);

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

/** { winner, line } once somebody has three in a row, else null. */
export function findWin(board) {
  const line = LINES.find(([a, b, c]) => board[a] && board[a] === board[b] && board[a] === board[c]);
  return line ? { winner: board[line[0]], line } : null;
}

export const emptyCells = (board) => board.flatMap((mark, i) => (mark ? [] : [i]));
export const isDraw = (board) => !findWin(board) && emptyCells(board).length === 0;
export const other = (mark) => (mark === "X" ? "O" : "X");

const place = (board, cell, mark) => board.map((current, i) => (i === cell ? mark : current));
const pick = (list, random) => list[Math.floor(random() * list.length)];

/** Score for the player to move: positive wins, sooner is better. */
function minimax(board, mark) {
  if (findWin(board)) return -1 - emptyCells(board).length; // the last move won it
  const cells = emptyCells(board);
  if (cells.length === 0) return 0;
  return Math.max(...cells.map((cell) => -minimax(place(board, cell, mark), other(mark))));
}

/**
 * easy: plays anywhere. medium: takes a win and blocks yours, otherwise plays
 * anywhere. hard: plays perfectly.
 */
export function chooseMove(board, mark, difficulty, random = Math.random) {
  const cells = emptyCells(board);
  if (difficulty === "hard") {
    const scores = cells.map((cell) => -minimax(place(board, cell, mark), other(mark)));
    const best = Math.max(...scores);
    return pick(cells.filter((_, i) => scores[i] === best), random);
  }
  if (difficulty === "medium") {
    const completes = (player) => cells.find((cell) => findWin(place(board, cell, player)));
    const urgent = completes(mark) ?? completes(other(mark));
    if (urgent !== undefined) return urgent;
  }
  return pick(cells, random);
}
