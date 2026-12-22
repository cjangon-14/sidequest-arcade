// 2048 rules on a 4x4 board. cells is an array of 16: null or { id, value }.
// Ids let the page slide the same tile from square to square.
export const SIZE = 4;
export const GOAL = 2048;

let nextId = 1;
const tile = (value) => ({ id: nextId++, value });

/** The four lines to slide along, each listed from the wall the tiles move towards. */
function linesFor(direction) {
  return Array.from({ length: SIZE }, (_, line) => {
    const horizontal = direction === "left" || direction === "right";
    const indexes = Array.from({ length: SIZE }, (_, i) => (horizontal ? line * SIZE + i : i * SIZE + line));
    return direction === "right" || direction === "down" ? indexes.reverse() : indexes;
  });
}

export function fromValues(values, score = 0) {
  return { cells: values.map((value) => (value ? tile(value) : null)), score };
}
export const toValues = (state) => state.cells.map((cell) => cell?.value ?? 0);

/** Adds a 2 (nine times in ten) or a 4 on a random empty square. */
export function addTile(state, random = Math.random) {
  const free = state.cells.flatMap((cell, i) => (cell ? [] : [i]));
  if (free.length === 0) return state;
  const cells = state.cells.slice();
  cells[free[Math.floor(random() * free.length)]] = tile(random() < 0.9 ? 2 : 4);
  return { ...state, cells };
}

export const createGame = (random = Math.random) =>
  addTile(addTile({ cells: Array(SIZE * SIZE).fill(null), score: 0 }, random), random);

/**
 * Slide every tile. Each tile merges at most once per move.
 * Returns { state, moved, gained, merged: [{ id, from: [id, id], index }] }
 * without adding the new random tile.
 */
export function slide(state, direction) {
  const cells = Array(SIZE * SIZE).fill(null);
  const merged = [];
  let gained = 0;
  for (const line of linesFor(direction)) {
    const tiles = line.map((i) => state.cells[i]).filter(Boolean);
    let slot = 0;
    for (let i = 0; i < tiles.length; i++, slot++) {
      const index = line[slot];
      if (tiles[i].value === tiles[i + 1]?.value) {
        const joined = tile(tiles[i].value * 2);
        cells[index] = joined;
        merged.push({ id: joined.id, from: [tiles[i].id, tiles[i + 1].id], index });
        gained += joined.value;
        i++;
      } else {
        cells[index] = tiles[i];
      }
    }
  }
  const moved = merged.length > 0 || cells.some((cell, i) => cell?.id !== state.cells[i]?.id);
  return { state: { cells, score: state.score + gained }, moved, gained, merged };
}

export const canMove = (state) =>
  state.cells.includes(null) || ["left", "up"].some((direction) => slide(state, direction).moved);
export const highestTile = (state) => Math.max(...toValues(state));
