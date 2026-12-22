import test from "node:test";
import assert from "node:assert/strict";
import * as pong from "../games/pong/engine.js";
import * as snake from "../games/snake/engine.js";
import * as ttt from "../games/tic-tac-toe/engine.js";
import * as g2048 from "../games/2048/engine.js";
import * as memory from "../games/memory-match/engine.js";

/** Repeatable random numbers. */
const seeded = (seed = 1) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// ---------- 2048 ----------
const row = (values, direction) => {
  const result = g2048.slide(g2048.fromValues([...values, ...Array(12).fill(0)]), direction);
  return [g2048.toValues(result.state).slice(0, 4), result.gained, result.moved];
};
test("2048: merging rules", () => {
  assert.deepEqual(row([2, 2, 2, 2], "left"), [[4, 4, 0, 0], 8, true]);
  assert.deepEqual(row([2, 2, 2, 0], "left"), [[4, 2, 0, 0], 4, true]);
  assert.deepEqual(row([2, 2, 2, 0], "right"), [[0, 0, 2, 4], 4, true]);
  assert.deepEqual(row([4, 2, 2, 0], "left"), [[4, 4, 0, 0], 4, true], "a merged tile must not merge again");
  assert.deepEqual(row([2, 0, 0, 2], "left"), [[4, 0, 0, 0], 4, true]);
  assert.deepEqual(row([2, 4, 2, 4], "left"), [[2, 4, 2, 4], 0, false]);
});
test("2048: vertical moves", () => {
  const state = g2048.fromValues([2, 0, 0, 0, 2, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(g2048.toValues(g2048.slide(state, "down").state).filter((_, i) => i % 4 === 0), [0, 0, 4, 4]);
  assert.deepEqual(g2048.toValues(g2048.slide(state, "up").state).filter((_, i) => i % 4 === 0), [4, 4, 0, 0]);
});
test("2048: game over only when full with nothing to merge", () => {
  assert.equal(g2048.canMove(g2048.fromValues([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2])), false);
  assert.equal(g2048.canMove(g2048.fromValues([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 4])), true);
  assert.equal(g2048.canMove(g2048.fromValues([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 0])), true);
});
test("2048: full random games keep the tile total consistent", () => {
  const random = seeded(7);
  let state = g2048.createGame(random);
  assert.equal(g2048.toValues(state).filter(Boolean).length, 2);
  while (g2048.canMove(state)) {
    const result = g2048.slide(state, ["up", "down", "left", "right"][Math.floor(random() * 4)]);
    if (!result.moved) continue;
    const sum = (s) => g2048.toValues(s).reduce((a, b) => a + b);
    assert.equal(sum(result.state), sum(state));
    state = g2048.addTile(result.state, random);
  }
});

// ---------- Snake ----------
test("snake: eats, grows, and never puts food on itself", () => {
  const game = snake.createGame(seeded(3));
  game.food = { x: game.cells[0].x + 1, y: game.cells[0].y };
  assert.equal(snake.step(game, seeded(3)), "ate");
  assert.equal(game.cells.length, 4);
  assert.equal(game.score, 1);
  assert.ok(!game.cells.some((c) => c.x === game.food.x && c.y === game.food.y));
});
test("snake: cannot reverse, even with two quick turns", () => {
  const game = snake.createGame(seeded(3));
  assert.equal(snake.turn(game, "left"), false);
  assert.equal(snake.turn(game, "up"), true);
  assert.equal(snake.turn(game, "down"), false);
  assert.equal(snake.turn(game, "left"), true);
});
test("snake: walls and its own body end the game; chasing the tail does not", () => {
  const wall = snake.createGame(seeded(3));
  wall.food = { x: 0, y: 0 };
  let result = null;
  for (let i = 0; i < 20 && !result; i++) result = snake.step(wall);
  assert.equal(result, "died");

  const loop = [{ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 6 }, { x: 5, y: 6 }];
  const chasing = { ...snake.createGame(), cells: loop.map((c) => ({ ...c })), direction: "left", queue: ["down"], food: { x: 0, y: 0 } };
  assert.equal(snake.step(chasing), null);
  const biting = { ...snake.createGame(), cells: [...loop, { x: 4, y: 6 }], direction: "left", queue: ["down"], food: { x: 0, y: 0 } };
  assert.equal(snake.step(biting), "died");
});
test("snake: filling the board wins, and speed rises with score", () => {
  const game = { ...snake.createGame(Math.random, 5), size: 2, cells: [{ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }], direction: "right", queue: ["down"], food: { x: 1, y: 1 } };
  assert.equal(snake.step(game), "won");
  assert.ok(snake.secondsPerStep(30) < snake.secondsPerStep(0));
});

// ---------- Tic-Tac-Toe ----------
test("tic-tac-toe: wins and draws", () => {
  assert.deepEqual(ttt.findWin(["O", "X", "O", "X", "O", "X", "O", null, null]).line, [2, 4, 6]);
  assert.equal(ttt.isDraw(["X", "O", "X", "X", "O", "O", "O", "X", "X"]), true);
  assert.equal(ttt.isDraw(ttt.createBoard()), false);
});
test("tic-tac-toe: the hard bot never loses, whatever you play", () => {
  let games = 0;
  const explore = (board, turn) => {
    const win = ttt.findWin(board);
    if (win || ttt.isDraw(board)) { games++; assert.notEqual(win?.winner, "X"); return; }
    const cells = turn === "O" ? [ttt.chooseMove(board, "O", "hard", seeded(games + 1))] : ttt.emptyCells(board);
    for (const cell of cells) explore(board.map((m, i) => (i === cell ? turn : m)), ttt.other(turn));
  };
  explore(ttt.createBoard(), "X");
  explore(ttt.createBoard(), "O");
  assert.ok(games > 100);
});
test("tic-tac-toe: the medium bot wins or blocks", () => {
  assert.equal(ttt.chooseMove(["O", "O", null, "X", "X", null, null, null, null], "O", "medium"), 2);
  assert.equal(ttt.chooseMove(["O", null, null, "X", "X", null, null, null, null], "O", "medium"), 5);
});

// ---------- Memory Match ----------
test("memory: matching, missing and completing", () => {
  const state = memory.createGame("easy", [..."abcdefghijkl"], seeded(5));
  assert.equal(state.cards.length, 12);
  const pairs = Map.groupBy(state.cards.map((c, i) => [c.symbol, i]), ([symbol]) => symbol);
  const all = [...pairs.values()].map((p) => p.map(([, i]) => i));
  assert.ok(all.every((p) => p.length === 2));

  assert.equal(memory.flip(state, all[0][0]), "first");
  assert.equal(memory.flip(state, all[0][0]), null, "same card twice");
  assert.equal(memory.flip(state, all[1][0]), "miss");
  assert.equal(memory.flip(state, all[2][0]), null, "third card while two are open");
  memory.closeOpen(state);
  all.forEach(([a, b], i) => {
    assert.equal(memory.flip(state, a), "first");
    assert.equal(memory.flip(state, b), i === all.length - 1 ? "complete" : "match");
  });
  assert.equal(state.moves, 7);
});

// ---------- Pong ----------
/** Plays a match between a scripted left paddle and the computer. */
function simulate(level, seed, leftSpeed = 400) {
  const random = seeded(seed);
  const match = pong.createMatch(random);
  for (let i = 0; i < 120 * 600 && Math.max(match.left.score, match.right.score) < 7; i++) {
    const target = match.ball.vx < 0 ? match.ball.y + Math.sin(i / 90) * 40 : 250;
    pong.movePaddle(match.left, { target }, 1 / 120, leftSpeed);
    pong.movePaddle(match.right, { target: pong.computerTarget(match, level) }, 1 / 120, pong.levels[level].speed);
    pong.step(match, 1 / 120, random);
    assert.ok(match.ball.y >= 0 && match.ball.y <= pong.COURT.height, "ball stays on court");
  }
  return match;
}
test("pong: matches finish, and harder computers win more", () => {
  const margin = (level) => Array.from({ length: 12 }, (_, i) => simulate(level, i + 1))
    .reduce((sum, m) => sum + m.right.score - m.left.score, 0);
  const [easy, normal, hard] = ["easy", "normal", "hard"].map(margin);
  console.log("computer margin over 12 matches:", { easy, normal, hard });
  assert.ok(easy < normal && normal < hard);
});
test("pong: the ball cannot pass through a paddle at top speed", () => {
  const match = pong.createMatch(seeded(1));
  match.ball = { x: 400, y: 250, vx: -pong.BALL.maxSpeed, vy: 0, wait: 0 };
  let event = null;
  for (let i = 0; i < 120 && event !== "hit"; i++) event = pong.step(match, 1 / 120);
  assert.equal(event, "hit");
  assert.ok(match.ball.vx > 0);
});
