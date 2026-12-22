/**
 * The game registry. The homepage, game pages and "next game" links are all
 * driven by this list. To add a game, create games/<id>/ and add an entry here.
 *
 *   status    "live" | "new" | "soon"  ("soon" shows the card without a play link)
 *   minutes   rough length of one round, used by the "Short on time?" list
 *   record    turns saved stats into one line for the game card, or null
 */
import { formatTime } from "./core/dom.js";

export const categories = ["Arcade", "Strategy", "Puzzle", "Classic"];

const winLoss = (s) => (s.wins || s.losses || s.draws
  ? `${s.wins ?? 0} won, ${s.losses ?? 0} lost${s.draws ? `, ${s.draws} drawn` : ""}`
  : null);

const bestTime = (s) => {
  const times = Object.values(s.bestTime ?? {});
  return times.length ? `Best: ${formatTime(Math.min(...times))}` : null;
};

export const games = [
  {
    id: "chess",
    title: "Chess",
    blurb: "Fifteen centuries old and still picking fights. Take on a friend or three strengths of bot.",
    categories: ["Strategy", "Classic"],
    players: "1–2 players",
    minutes: 20,
    status: "live",
    featured: true,
    record: winLoss,
  },
  {
    id: "breakout",
    title: "Breakout",
    blurb: "A wall of bricks, one ball, and a paddle that is never quite where you left it.",
    categories: ["Arcade", "Classic"],
    players: "1 player",
    minutes: 5,
    status: "new",
    record: (s) => (s.best ? `Best: ${s.best}` : null),
  },
  {
    id: "snake",
    title: "Snake",
    blurb: "Eat, grow, and try not to meet yourself coming back.",
    categories: ["Arcade", "Classic"],
    players: "1 player",
    minutes: 2,
    status: "live",
    record: (s) => (s.best ? `Best: ${s.best}` : null),
  },
  {
    id: "connect-four",
    title: "Connect Four",
    blurb: "Drop discs, build a row, and spot theirs before it is too late.",
    categories: ["Strategy", "Classic"],
    players: "1–2 players",
    minutes: 4,
    status: "new",
    record: winLoss,
  },
  {
    id: "tic-tac-toe",
    title: "Tic-Tac-Toe",
    blurb: "Three in a row. The hard bot has never lost. Go on, then.",
    categories: ["Strategy", "Classic"],
    players: "1–2 players",
    minutes: 1,
    status: "live",
    record: winLoss,
  },
  {
    id: "2048",
    title: "2048",
    blurb: "Slide matching numbers together until the board runs out of patience.",
    categories: ["Puzzle"],
    players: "1 player",
    minutes: 8,
    status: "live",
    record: (s) => (s.best ? `Best: ${s.best.toLocaleString("en")}` : null),
  },
  {
    id: "pong",
    title: "Pong",
    blurb: "Two paddles, one ball, no excuses.",
    categories: ["Arcade", "Classic"],
    players: "1–2 players",
    minutes: 3,
    status: "live",
    record: winLoss,
  },
  {
    id: "word-quest",
    title: "Word Quest",
    blurb: "One hidden word, five letters, six guesses. A new one whenever you like.",
    categories: ["Puzzle"],
    players: "1 player",
    minutes: 3,
    status: "new",
    record: (s) => (s.wins ? `Found: ${s.wins}` : null),
  },
  {
    id: "minesweeper",
    title: "Minesweeper",
    blurb: "Count carefully, flag wisely, and tread somewhere else.",
    categories: ["Puzzle", "Classic"],
    players: "1 player",
    minutes: 5,
    status: "new",
    record: bestTime,
  },
  {
    id: "memory-match",
    title: "Memory Match",
    blurb: "A satchel of loot, all of it in pairs. Where did you put that key?",
    categories: ["Puzzle"],
    players: "1 player",
    minutes: 2,
    status: "live",
    record: bestTime,
  },
];

export const getGame = (id) => games.find((game) => game.id === id);
export const isPlayable = (game) => game.status !== "soon";

/** The next playable game after this one, wrapping round. */
export function nextGame(id) {
  const playable = games.filter(isPlayable);
  return playable[(playable.findIndex((game) => game.id === id) + 1) % playable.length];
}
