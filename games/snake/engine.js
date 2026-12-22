// Snake rules on a square grid. cells[0] is the head.
export const SIZE = 17;

const vectors = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const opposite = { up: "down", down: "up", left: "right", right: "left" };

export function createGame(random = Math.random, size = SIZE) {
  const middle = Math.floor(size / 2);
  const game = {
    size,
    cells: [3, 2, 1].map((x) => ({ x: x + 1, y: middle })),
    lastTail: { x: 1, y: middle },
    direction: "right",
    queue: [],
    score: 0,
    food: null,
  };
  placeFood(game, random);
  return game;
}

/** Queue a turn. Two can wait at once, so quick double turns aren't lost. */
export function turn(game, direction) {
  const from = game.queue.at(-1) ?? game.direction;
  if (direction === from || direction === opposite[from] || game.queue.length >= 2) return false;
  game.queue.push(direction);
  return true;
}

function placeFood(game, random) {
  const free = [];
  for (let y = 0; y < game.size; y++) {
    for (let x = 0; x < game.size; x++) {
      if (!game.cells.some((cell) => cell.x === x && cell.y === y)) free.push({ x, y });
    }
  }
  game.food = free.length ? free[Math.floor(random() * free.length)] : null;
}

/** Move one square. Returns "ate", "died", "won" or null. */
export function step(game, random = Math.random) {
  game.direction = game.queue.shift() ?? game.direction;
  const [dx, dy] = vectors[game.direction];
  const head = { x: game.cells[0].x + dx, y: game.cells[0].y + dy };
  const eats = game.food !== null && head.x === game.food.x && head.y === game.food.y;

  const hitsWall = head.x < 0 || head.y < 0 || head.x >= game.size || head.y >= game.size;
  // The tail moves out of the way, unless this bite makes the snake longer.
  const body = eats ? game.cells : game.cells.slice(0, -1);
  if (hitsWall || body.some((cell) => cell.x === head.x && cell.y === head.y)) return "died";

  game.cells.unshift(head);
  if (!eats) {
    game.lastTail = game.cells.pop();
    return null;
  }
  game.lastTail = game.cells.at(-1);
  game.score++;
  placeFood(game, random);
  return game.food ? "ate" : "won";
}

/** Speed goes up one level for every three apples, to a limit. */
export const levelOf = (score) => Math.min(12, 1 + Math.floor(score / 3));
export const secondsPerStep = (score) => 0.17 * 0.92 ** (levelOf(score) - 1);
