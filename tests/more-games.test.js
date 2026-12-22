import test from "node:test";
import assert from "node:assert/strict";
import * as breakout from "../games/breakout/engine.js";
import * as mines from "../games/minesweeper/engine.js";
import * as four from "../games/connect-four/engine.js";
import * as word from "../games/word-quest/engine.js";
import { words } from "../games/word-quest/words.js";

const seeded = (seed = 1) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// ---------- Breakout ----------
test("breakout: a perfect player clears every layout, and the ball stays on court", () => {
  const random = seeded(4);
  const game = breakout.createGame();
  for (let level = 1; level <= 4; level++) {
    let event = null;
    let steps = 0;
    while (event !== "cleared") {
      assert.ok(++steps < 120 * 600, `level ${level} takes too long`);
      if (game.ball.resting) breakout.launch(game, random);
      // Hit with a different part of the paddle each time, so the ball covers the court.
      breakout.movePaddle(game, { target: game.ball.x + Math.sin(steps / 200) * 42 }, 1 / 120);
      event = breakout.step(game, 1 / 120);
      assert.ok(game.ball.x > 0 && game.ball.x < breakout.COURT.width && game.ball.y > 0);
      assert.notEqual(event, "lost");
    }
    breakout.startLevel(game, level + 1);
  }
  assert.equal(game.lives, breakout.LIVES);
});
test("breakout: missing costs a life, and the third miss ends the game", () => {
  const game = breakout.createGame();
  const events = [];
  for (let i = 0; i < 120 * 120 && events.at(-1) !== "over"; i++) {
    breakout.launch(game, seeded(2));
    breakout.movePaddle(game, { target: game.ball.x < 320 ? 640 : 0 }, 1 / 120);
    const event = breakout.step(game, 1 / 120);
    if (event === "lost" || event === "over") events.push(event);
  }
  assert.deepEqual(events, ["lost", "lost", "over"]);
});
test("breakout: strong bricks take two hits", () => {
  const game = breakout.createGame();
  game.bricks = [{ x: 300, y: 200, width: 57, height: 22, row: 0, hits: 2, points: 20 }];
  const shoot = () => { game.ball = { x: 328, y: 260, vx: 0, vy: -400, speed: 400, resting: false }; let e; do e = breakout.step(game, 1 / 120); while (!e); return e; };
  assert.equal(shoot(), "crack");
  assert.ok(game.ball.vy > 0);
  assert.equal(shoot(), "cleared");
  assert.equal(game.score, 20);
});

// ---------- Minesweeper ----------
test("minesweeper: the first click is always safe and opens space", () => {
  for (const level of Object.keys(mines.levels)) {
    for (let seed = 1; seed <= 100; seed++) {
      const game = mines.createGame(level);
      const index = (seed * 7) % game.cells.length;
      mines.open(game, index, seeded(seed));
      assert.notEqual(game.status, "lost");
      assert.equal(game.cells[index].near, 0);
      assert.equal(game.cells.filter((c) => c.mine).length, game.mines);
    }
  }
});
test("minesweeper: numbers, flood fill, flags, winning and losing", () => {
  const setup = () => { const g = mines.createGame("small"); mines.layMines(g, 0, null, [80, 78]); return g; };
  const game = setup();
  assert.equal(game.cells[79].near, 2);
  mines.open(game, 0);
  assert.equal(game.cells.filter((c) => !c.open).length, 3, "all but the two mines and the corner between them");
  assert.equal(game.status, "playing");
  mines.toggleFlag(game, 79);
  assert.equal(mines.open(game, 79), false, "a flagged square can't be opened");
  mines.toggleFlag(game, 79);
  mines.open(game, 79);
  assert.equal(game.status, "won");

  const losing = setup();
  mines.open(losing, 80);
  assert.equal(losing.status, "lost");
});
test("minesweeper: opening around a number needs the right number of flags", () => {
  const game = mines.createGame("small");
  mines.layMines(game, 80, null, [0]);
  mines.open(game, 1);
  assert.equal(mines.openAround(game, 1), false);
  mines.toggleFlag(game, 0);
  assert.equal(mines.openAround(game, 1), true);
  assert.equal(game.status, "won");
  const wrong = mines.createGame("small");
  mines.layMines(wrong, 80, null, [0]);
  mines.open(wrong, 1);
  mines.toggleFlag(wrong, 2);
  mines.openAround(wrong, 1);
  assert.equal(wrong.status, "lost", "a wrong flag is punished");
});

// ---------- Connect Four ----------
const play = (columns) => columns.reduce(({ board, player }, column) => {
  board[four.landing(board, column)] = player;
  return { board, player: four.other(player) };
}, { board: four.createBoard(), player: 1 });

test("connect four: finds wins in every direction, never across an edge", () => {
  assert.equal(four.findWin(play([0, 0, 1, 1, 2, 2, 3]).board).winner, 1);
  assert.equal(four.findWin(play([0, 1, 0, 1, 0, 1, 0]).board).winner, 1);
  assert.equal(four.findWin(play([0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]).board).winner, 1);
  assert.equal(four.findWin(play([6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3]).board).winner, 1);
  const wrapped = four.createBoard();
  for (const i of [33, 34, 35, 36]) wrapped[i] = 1; // end of one row, start of the next
  assert.equal(four.findWin(wrapped), null);
});
test("connect four: columns fill up", () => {
  const { board } = play([0, 0, 0, 0, 0, 0]);
  assert.equal(four.landing(board, 0), -1);
  assert.deepEqual(four.openColumns(board), [1, 2, 3, 4, 5, 6]);
});
test("connect four: medium and hard take wins and block threats", () => {
  for (const level of ["medium", "hard"]) {
    assert.equal(four.chooseColumn(play([3, 0, 3, 0, 3]).board, 2, level), 3, `${level} blocks`);
    assert.equal(four.chooseColumn(play([3, 0, 3, 0, 6, 0, 6]).board, 2, level), 0, `${level} wins`);
  }
});
test("connect four: stronger bots beat weaker ones", () => {
  const match = (first, second, seed) => {
    const random = seeded(seed);
    const board = four.createBoard();
    let player = 1;
    while (!four.findWin(board) && !four.isDraw(board)) {
      board[four.landing(board, four.chooseColumn(board, player, player === 1 ? first : second, random))] = player;
      player = four.other(player);
    }
    return four.findWin(board)?.winner ?? 0;
  };
  // Each pairing plays both ways round, so going first doesn't decide it.
  const margin = (weak, strong, seeds) => seeds.reduce((sum, seed) => {
    const second = match(weak, strong, seed);
    const first = match(strong, weak, seed);
    return sum + (second === 2) - (second === 1) + (first === 1) - (first === 2);
  }, 0);
  const results = { mediumOverEasy: margin("easy", "medium", [1, 2, 3, 4, 5, 6]), hardOverMedium: margin("medium", "hard", [1, 2, 3, 4, 5, 6]) };
  console.log("connect four, wins minus losses over 12 games:", results);
  assert.ok(results.mediumOverEasy >= 8);
  assert.ok(results.hardOverMedium >= 4);
});

// ---------- Word Quest ----------
test("word quest: repeated letters are only marked as often as they appear", () => {
  const short = (guess, answer) => word.scoreGuess(guess, answer).map((m) => m[0]).join("");
  assert.equal(short("crane", "crane"), "ccccc");
  assert.equal(short("sheep", "crane"), "aapaa");
  assert.equal(short("allow", "label"), "pppaa");
  assert.equal(short("eerie", "sheep"), "ppaaa");
  assert.equal(short("melee", "sheep"), "apaca");
  assert.equal(short("lolly", "label"), "capaa");
});
test("word quest: keyboard, winning and losing", () => {
  assert.deepEqual(word.keyMarks(["eagle", "crane"], "crane"), { e: "correct", a: "correct", g: "absent", l: "absent", c: "correct", r: "correct", n: "correct" });
  assert.equal(word.statusOf(["eagle", "crane"], "crane"), "won");
  assert.equal(word.statusOf(Array(6).fill("eagle"), "crane"), "lost");
  assert.equal(word.statusOf(["eagle"], "crane"), "playing");
});
test("word quest: the word list is clean", () => {
  assert.deepEqual(words.filter((w) => !/^[a-z]{5}$/.test(w)), []);
  assert.deepEqual(words.filter((w, i) => words.indexOf(w) !== i), []);
  assert.ok(words.length > 400);
  assert.equal(word.pickWord(["apple", "crane"], ["apple"]), "crane");
});
