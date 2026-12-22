// Pong rules on an 800x500 court. No drawing, no input: just physics.
export const COURT = { width: 800, height: 500 };
export const PADDLE = { width: 14, height: 92, inset: 26, speed: 520 };
export const BALL = { size: 15, startSpeed: 400, maxSpeed: 980, speedUp: 1.05 };
const SERVE_DELAY = 0.8;
const MAX_ANGLE = (52 * Math.PI) / 180;

/** How the computer plays: paddle speed, aiming error, and whether it reads bounces. */
export const levels = {
  easy: { speed: 215, error: 58, predicts: false },
  normal: { speed: 330, error: 44, predicts: false },
  hard: { speed: 470, error: 36, predicts: true },
};

export function createMatch(random = Math.random) {
  const match = {
    left: { y: COURT.height / 2, score: 0 },
    right: { y: COURT.height / 2, score: 0 },
    ball: null,
    aim: 0,
  };
  serve(match, random() < 0.5 ? -1 : 1, random);
  return match;
}

function serve(match, direction, random) {
  const angle = (random() - 0.5) * 0.9;
  match.ball = {
    x: COURT.width / 2,
    y: COURT.height / 2,
    vx: Math.cos(angle) * BALL.startSpeed * direction,
    vy: Math.sin(angle) * BALL.startSpeed,
    wait: SERVE_DELAY,
  };
}

const clampPaddle = (y) => Math.min(COURT.height - PADDLE.height / 2, Math.max(PADDLE.height / 2, y));

/** Moves a paddle. input: { direction: -1 | 0 | 1 } or { target: y } */
export function movePaddle(paddle, { direction = 0, target = null }, seconds, speed = PADDLE.speed) {
  const reach = speed * seconds;
  const delta = target === null ? direction * reach : Math.max(-reach, Math.min(reach, target - paddle.y));
  paddle.y = clampPaddle(paddle.y + delta);
}

/** Where the computer (right paddle) wants to be. */
export function computerTarget(match, level) {
  const { ball } = match;
  if (ball.vx <= 0 || ball.wait > 0) return COURT.height / 2;
  let y = ball.y;
  if (levels[level].predicts) {
    // Follow the ball to the paddle, folding the path at each wall.
    const span = COURT.height - BALL.size;
    const time = (COURT.width - PADDLE.inset - PADDLE.width - ball.x) / ball.vx;
    const travelled = ball.y - BALL.size / 2 + ball.vy * time;
    const folded = ((travelled % (2 * span)) + 2 * span) % (2 * span);
    y = (folded > span ? 2 * span - folded : folded) + BALL.size / 2;
  }
  return y + match.aim * levels[level].error;
}

/** Advance the ball. Returns "hit", "wall", "left" or "right" (who scored), or null. */
export function step(match, seconds, random = Math.random) {
  const { ball } = match;
  if (ball.wait > 0) {
    ball.wait -= seconds;
    return null;
  }
  ball.x += ball.vx * seconds;
  ball.y += ball.vy * seconds;
  const half = BALL.size / 2;
  let event = null;

  if ((ball.y < half && ball.vy < 0) || (ball.y > COURT.height - half && ball.vy > 0)) {
    ball.vy = -ball.vy;
    ball.y = Math.min(COURT.height - half, Math.max(half, ball.y));
    event = "wall";
  }

  const goingLeft = ball.vx < 0;
  const paddle = goingLeft ? match.left : match.right;
  const face = goingLeft ? PADDLE.inset + PADDLE.width : COURT.width - PADDLE.inset - PADDLE.width;
  const depth = goingLeft ? face - (ball.x - half) : ball.x + half - face;
  const offset = ball.y - paddle.y;
  if (depth >= 0 && depth <= PADDLE.width + half && Math.abs(offset) <= PADDLE.height / 2 + half) {
    // Where it lands on the paddle sets the angle; every hit is a bit faster.
    const speed = Math.min(BALL.maxSpeed, Math.hypot(ball.vx, ball.vy) * BALL.speedUp);
    const angle = Math.max(-1, Math.min(1, offset / (PADDLE.height / 2))) * MAX_ANGLE;
    ball.vx = Math.cos(angle) * speed * (goingLeft ? 1 : -1);
    ball.vy = Math.sin(angle) * speed;
    ball.x = goingLeft ? face + half : face - half;
    match.aim = random() * 2 - 1;
    return "hit";
  }

  if (ball.x < -half || ball.x > COURT.width + half) {
    const scorer = ball.x < 0 ? "right" : "left";
    match[scorer].score++;
    serve(match, scorer === "left" ? 1 : -1, random); // whoever lost the point receives
    return scorer;
  }
  return event;
}
