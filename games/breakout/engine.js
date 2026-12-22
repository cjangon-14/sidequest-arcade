// Breakout rules on a 640x560 court. No drawing, no input.
export const COURT = { width: 640, height: 560 };
export const PADDLE = { width: 100, height: 14, y: 520, speed: 620 };
export const BALL = { size: 13, maxSpeed: 640 };
export const LIVES = 3;

const COLUMNS = 10;
const GAP = 6;
const TOP = 56;
const BRICK = { width: (COURT.width - GAP * (COLUMNS + 1)) / COLUMNS, height: 22 };
const MAX_ANGLE = (62 * Math.PI) / 180; // from straight up, so the ball never crawls sideways

// One character per brick: "1" breaks in one hit, "2" needs two, "." is a gap.
const LAYOUTS = [
  ["1111111111", "1111111111", "1111111111", "1111111111", "1111111111"],
  ["2222222222", "1.11..11.1", "1111111111", "11.1111.11", "1111111111", "..111111.."],
  ["....22....", "...1111...", "..122221..", ".11111111.", "2211111122", "1111..1111"],
  ["2.2.22.2.2", "1111111111", ".22222222.", "1111111111", "2.2.22.2.2", "1111111111", "1.1.11.1.1"],
];

const startSpeed = (level) => Math.min(480, 330 + (level - 1) * 30);

function buildBricks(level) {
  const layout = LAYOUTS[(level - 1) % LAYOUTS.length];
  return layout.flatMap((line, row) => [...line].flatMap((mark, column) => (mark === "." ? [] : [{
    x: GAP + column * (BRICK.width + GAP),
    y: TOP + row * (BRICK.height + GAP),
    ...BRICK,
    row,
    hits: Number(mark),
    points: (layout.length - row) * 10 * Number(mark), // higher rows are worth more
  }])));
}

export function createGame() {
  const game = { paddle: { x: COURT.width / 2 }, lives: LIVES, score: 0 };
  return startLevel(game, 1);
}

export function startLevel(game, level) {
  game.level = level;
  game.bricks = buildBricks(level);
  restBall(game);
  return game;
}

/** Puts the ball back on the paddle, waiting to be launched. */
function restBall(game) {
  game.ball = { x: game.paddle.x, y: PADDLE.y - BALL.size / 2, vx: 0, vy: 0, resting: true, speed: startSpeed(game.level) };
}

function aim(ball, angle) {
  ball.vx = Math.sin(angle) * ball.speed;
  ball.vy = -Math.cos(angle) * ball.speed;
}

export function launch(game, random = Math.random) {
  if (!game.ball.resting) return false;
  game.ball.resting = false;
  aim(game.ball, (random() < 0.5 ? -1 : 1) * (0.25 + random() * 0.35));
  return true;
}

/** input: { direction: -1 | 0 | 1 } or { target: x } */
export function movePaddle(game, { direction = 0, target = null }, seconds) {
  const x = target ?? game.paddle.x + direction * PADDLE.speed * seconds;
  game.paddle.x = Math.min(COURT.width - PADDLE.width / 2, Math.max(PADDLE.width / 2, x));
  if (game.ball.resting) game.ball.x = game.paddle.x;
}

/** Returns "brick", "crack", "wall", "paddle", "lost", "over", "cleared" or null. */
export function step(game, seconds) {
  const { ball, paddle } = game;
  if (ball.resting) return null;
  ball.x += ball.vx * seconds;
  ball.y += ball.vy * seconds;
  const half = BALL.size / 2;
  let event = null;

  if (ball.x < half || ball.x > COURT.width - half) {
    ball.vx = Math.abs(ball.vx) * (ball.x < half ? 1 : -1);
    ball.x = Math.min(COURT.width - half, Math.max(half, ball.x));
    event = "wall";
  }
  if (ball.y < half) {
    ball.vy = Math.abs(ball.vy);
    ball.y = half;
    event = "wall";
  }

  const offset = ball.x - paddle.x;
  if (ball.vy > 0 && ball.y + half >= PADDLE.y && ball.y - half <= PADDLE.y + PADDLE.height
      && Math.abs(offset) <= PADDLE.width / 2 + half) {
    // Where it lands on the paddle sets the angle; every return is a bit faster.
    ball.speed = Math.min(BALL.maxSpeed, ball.speed * 1.015);
    aim(ball, Math.max(-1, Math.min(1, offset / (PADDLE.width / 2))) * MAX_ANGLE);
    ball.y = PADDLE.y - half;
    return "paddle";
  }

  const index = game.bricks.findIndex((b) =>
    ball.x + half > b.x && ball.x - half < b.x + b.width && ball.y + half > b.y && ball.y - half < b.y + b.height);
  if (index !== -1) {
    const brick = game.bricks[index];
    // Bounce off whichever side the ball has pushed into least.
    const overlapX = ball.vx > 0 ? ball.x + half - brick.x : brick.x + brick.width - (ball.x - half);
    const overlapY = ball.vy > 0 ? ball.y + half - brick.y : brick.y + brick.height - (ball.y - half);
    if (overlapX < overlapY) {
      ball.x -= Math.sign(ball.vx) * overlapX;
      ball.vx = -ball.vx;
    } else {
      ball.y -= Math.sign(ball.vy) * overlapY;
      ball.vy = -ball.vy;
    }
    brick.hits--;
    if (brick.hits > 0) return "crack";
    game.bricks.splice(index, 1);
    game.score += brick.points;
    return game.bricks.length === 0 ? "cleared" : "brick";
  }

  if (ball.y > COURT.height + BALL.size) {
    game.lives--;
    if (game.lives === 0) return "over";
    restBall(game);
    return "lost";
  }
  return event;
}
