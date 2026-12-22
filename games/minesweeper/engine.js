// Minesweeper rules on a square board. Mines are laid after the first click,
// so that click always opens some space.
export const levels = {
  small: { size: 9, mines: 10 },
  medium: { size: 12, mines: 22 },
  large: { size: 16, mines: 44 },
};

export function createGame(level) {
  const { size, mines } = levels[level];
  return {
    size,
    mines,
    laid: false,
    status: "playing", // playing | won | lost
    exploded: null,
    cells: Array.from({ length: size * size }, () => ({ mine: false, near: 0, open: false, flag: false })),
  };
}

export function neighbours(game, index) {
  const { size } = game;
  const row = Math.floor(index / size);
  const col = index % size;
  const found = [];
  for (let r = Math.max(0, row - 1); r <= Math.min(size - 1, row + 1); r++) {
    for (let c = Math.max(0, col - 1); c <= Math.min(size - 1, col + 1); c++) {
      if (r !== row || c !== col) found.push(r * size + c);
    }
  }
  return found;
}

/** Lay these mines, or random ones that keep clear of the first click. */
export function layMines(game, safeIndex, random = Math.random, chosen = null) {
  const keepClear = new Set([safeIndex, ...neighbours(game, safeIndex)]);
  const spots = chosen ?? (() => {
    const free = game.cells.map((_, i) => i).filter((i) => !keepClear.has(i));
    return Array.from({ length: game.mines }, () => free.splice(Math.floor(random() * free.length), 1)[0]);
  })();
  for (const i of spots) game.cells[i].mine = true;
  game.cells.forEach((cell, i) => { cell.near = neighbours(game, i).filter((n) => game.cells[n].mine).length; });
  game.laid = true;
}

/** Opens a square, and the space around it if it touches no mines. Returns true if anything changed. */
export function open(game, index, random = Math.random) {
  const cell = game.cells[index];
  if (game.status !== "playing" || cell.flag || cell.open) return false;
  if (!game.laid) layMines(game, index, random);
  if (cell.mine) {
    game.status = "lost";
    game.exploded = index;
    return true;
  }
  const queue = [index];
  while (queue.length) {
    const current = queue.pop();
    const here = game.cells[current];
    if (here.open || here.flag) continue;
    here.open = true;
    if (here.near === 0) queue.push(...neighbours(game, current));
  }
  if (game.cells.every((c) => c.open || c.mine)) game.status = "won";
  return true;
}

export function toggleFlag(game, index) {
  const cell = game.cells[index];
  if (game.status !== "playing" || cell.open) return false;
  cell.flag = !cell.flag;
  return true;
}

/** On an open number with that many flags around it, opens the rest of its neighbours. */
export function openAround(game, index) {
  const cell = game.cells[index];
  if (game.status !== "playing" || !cell.open || cell.near === 0) return false;
  const around = neighbours(game, index);
  if (around.filter((i) => game.cells[i].flag).length !== cell.near) return false;
  return around.map((i) => open(game, i)).some(Boolean);
}

export const minesLeft = (game) => game.mines - game.cells.filter((c) => c.flag).length;
