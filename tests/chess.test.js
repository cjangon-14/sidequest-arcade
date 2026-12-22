import test from "node:test";
import assert from "node:assert/strict";
import * as chess from "../games/chess/engine.js";

function fromFen(fen) {
  const [rows, turn, castling, enPassant] = fen.split(" ");
  const state = chess.createState();
  state.board = rows.split("/").map((row) => [...row].flatMap((c) => (/\d/.test(c) ? Array(Number(c)).fill("") : [c])));
  state.currentPlayer = turn === "w" ? "white" : "black";
  const rights = (k, q) => ({ kingMoved: false, rookHMoved: !castling.includes(k), rookAMoved: !castling.includes(q) });
  state.castlingRights = { white: rights("K", "Q"), black: rights("k", "q") };
  if (enPassant !== "-") {
    state.lastPawnMove = { col: "abcdefgh".indexOf(enPassant[0]), player: chess.opponentOf(state.currentPlayer) };
  }
  return state;
}

function perft(state, depth) {
  if (depth === 0) return 1;
  let count = 0;
  for (const m of chess.allMoves(state)) {
    const promotions = chess.isPromotion(state, m.fromRow, m.fromCol, m.toRow) ? ["Q", "R", "B", "N"] : ["Q"];
    for (const p of promotions) count += perft(chess.movePiece(state, m.fromRow, m.fromCol, m.toRow, m.toCol, p), depth - 1);
  }
  return count;
}

// Published node counts. A single wrong rule anywhere changes these numbers.
const positions = [
  ["starting position", "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -", [20, 400, 8902]],
  ["castling, pins, promotions", "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -", [48, 2039]],
  ["en passant and discovered checks", "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -", [14, 191, 2812, 43238]],
  ["promotion while in check", "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -", [6, 264, 9467]],
  ["underpromotion", "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -", [44, 1486]],
];
for (const [name, fen, counts] of positions) {
  test(`perft: ${name}`, () => {
    counts.forEach((expected, i) => assert.equal(perft(fromFen(fen), i + 1), expected, `depth ${i + 1}`));
  });
}

const canGo = (state, row, col, toRow, toCol) =>
  chess.getSafeLegalMoves(state, row, col).some((m) => m.row === toRow && m.col === toCol);

test("cannot castle into check, or with a captured rook", () => {
  assert.equal(canGo(fromFen("4k1r1/8/8/8/8/8/8/4K2R w K -"), 7, 4, 7, 6), false);
  assert.equal(canGo(fromFen("4k3/8/8/8/8/8/8/4K3 w KQ -"), 7, 4, 7, 6), false);
  assert.equal(canGo(fromFen("4k3/8/8/8/8/8/8/4K2R w K -"), 7, 4, 7, 6), true);
});

test("castling moves the rook too", () => {
  const after = chess.movePiece(fromFen("4k3/8/8/8/8/8/8/R3K3 w Q -"), 7, 4, 7, 2);
  assert.deepEqual(after.board[7], ["", "", "K", "R", "", "", "", ""]);
});

test("en passant cannot expose the king", () => {
  assert.equal(canGo(fromFen("4k3/8/8/K2pP2r/8/8/8/8 w - d6"), 3, 4, 2, 3), false);
  const legal = fromFen("4k3/8/8/3pP3/8/8/8/4K3 w - d6");
  assert.equal(canGo(legal, 3, 4, 2, 3), true);
  assert.equal(chess.movePiece(legal, 3, 4, 2, 3).board[3][3], "");
});

test("checkmate and stalemate", () => {
  const mate = fromFen("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq -");
  assert.equal(chess.isCheckmate(mate, "white"), true);
  const stale = fromFen("k7/2Q5/1K6/8/8/8/8/8 b - -");
  assert.equal(chess.isStalemate(stale, "black"), true);
  assert.equal(chess.isCheckmate(stale, "black"), false);
});

for (const level of ["easy", "medium", "hard"]) {
  test(`${level} bot takes a free queen and finds mate in one`, () => {
    const free = chess.findBestMove(fromFen("3r3k/8/8/8/3Q4/8/8/K7 b - -"), level);
    assert.deepEqual(free, { fromRow: 0, fromCol: 3, toRow: 4, toCol: 3 });
    const mating = fromFen("4r1k1/8/8/8/8/8/5PPP/6K1 b - -");
    const m = chess.findBestMove(mating, level);
    assert.equal(chess.isCheckmate(chess.movePiece(mating, m.fromRow, m.fromCol, m.toRow, m.toCol), "white"), true);
  });
}

test("medium bot does not take a defended pawn with its queen", () => {
  const move = chess.findBestMove(fromFen("3qk3/8/8/8/3P4/4P3/8/4K3 b - -"), "medium");
  assert.notDeepEqual([move.toRow, move.toCol], [4, 3]);
});

test("bot searches past promotions without crashing", () => {
  assert.ok(chess.findBestMove(fromFen("4k3/8/8/8/8/8/p7/4K3 b - -"), "hard"));
});

test("notation", () => {
  const note = (fen, fromRow, fromCol, toRow, toCol, promotion) => {
    const before = fromFen(fen);
    return chess.generateMoveNotation(before, chess.movePiece(before, fromRow, fromCol, toRow, toCol, promotion), { fromRow, fromCol, toRow, toCol, promotion });
  };
  assert.equal(note("4k3/8/8/8/8/8/8/4K2R w K -", 7, 4, 7, 6), "O-O");
  assert.equal(note("4k3/8/8/3pP3/8/8/8/4K3 w - d6", 3, 4, 2, 3), "exd6");
  assert.equal(note("4k3/P7/8/8/8/8/8/4K3 w - -", 1, 0, 0, 0, "Q"), "a8=Q+");
});

const go = (state, move) => {
  const [fromCol, fromRow, toCol, toRow] = [...move].map((c, i) => (i % 2 ? 8 - Number(c) : "abcdefgh".indexOf(c)));
  return chess.movePiece(state, fromRow, fromCol, toRow, toCol);
};
/** Plays moves like "g1f3" and returns every state, the last one being current. */
const line = (state, moves) => moves.split(" ").reduce((states, move) => [...states, go(states.at(-1), move)], [state]);
const drawAt = (states) => chess.drawReason(states.at(-1), states.slice(0, -1));

test("cannot castle with a rook that replaced a captured one", () => {
  const back = line(fromFen("4k3/8/8/3b4/8/8/R7/4K2R b K -"), "d5h1 a2h2 h1a8 h2h1 a8b7").at(-1);
  assert.equal(back.board[7][7], "R");
  assert.equal(canGo(back, 7, 4, 7, 6), false);
});

test("draw: not enough pieces to checkmate", () => {
  const isDead = (rows) => chess.isInsufficientMaterial(fromFen(`${rows} w - -`));
  assert.equal(isDead("4k3/8/8/8/8/8/8/4K3"), true);
  assert.equal(isDead("4k3/8/8/8/8/8/8/4KN2"), true);
  assert.equal(isDead("4k3/8/8/8/8/8/8/4KB2"), true);
  assert.equal(isDead("2b1k3/8/8/8/8/8/8/4KB2"), true, "bishops on the same colour");
  assert.equal(isDead("4kb2/8/8/8/8/8/8/4KB2"), false, "bishops on opposite colours");
  assert.equal(isDead("4k3/8/8/8/8/8/8/3NKN2"), false);
  assert.equal(isDead("4k3/8/8/8/8/8/P7/4K3"), false);
  assert.equal(isDead("4k3/8/8/8/8/8/8/R3K3"), false);
});

test("draw: the same position three times", () => {
  const twice = line(chess.createState(), "g1f3 g8f6 f3g1 f6g8");
  assert.equal(drawAt(twice), null);
  const states = line(chess.createState(), "g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8");
  assert.equal(drawAt(states), "repetition");
});

test("losing castling rights makes it a different position", () => {
  const start = fromFen("r3k3/7p/8/8/8/8/7P/R3K3 w Qq -");
  // The king returns to e1, but the first position still allowed castling.
  const states = line(start, "e1d1 e8d8 d1e1 d8e8 e1d1 e8d8 d1e1 d8e8");
  assert.equal(drawAt(states), null);
  assert.equal(drawAt([...states, ...line(states.at(-1), "e1d1 e8d8").slice(1)]), "repetition");
});

test("draw: 50 moves each without a capture or pawn move", () => {
  const state = fromFen("4k3/7p/8/8/8/8/7P/R3K3 w - -");
  state.quietMoves = 99;
  assert.equal(chess.drawReason(state), null);
  assert.equal(chess.drawReason(go(state, "a1b1")), "fifty");
  assert.equal(chess.drawReason(go(state, "h2h3")), null, "a pawn move starts the count again");
});

test("explains why a piece cannot move or castle", () => {
  assert.match(chess.whyStuck(chess.createState(), 7, 0), /blocked/);
  assert.match(chess.whyStuck(fromFen("4r1k1/8/8/8/8/8/4N3/4K3 w - -"), 6, 4), /pinned/);
  assert.match(chess.whyStuck(fromFen("4r1k1/8/8/8/8/8/P7/4K3 w - -"), 6, 0), /in check/);
  assert.equal(chess.whyStuck(chess.createState(), 6, 0), null);
  const problem = (fen) => chess.castlingProblem(fromFen(fen), "white", 7);
  assert.match(chess.castlingProblem(chess.createState(), "white", 7), /in between/);
  assert.match(problem("4k3/8/8/8/8/8/8/4K2R w - -"), /already moved/);
  assert.match(problem("4rk2/8/8/8/8/8/8/4K2R w K -"), /in check/);
  assert.match(problem("4kr2/8/8/8/8/8/8/4K2R w K -"), /attacked/);
  assert.equal(problem("4k3/8/8/8/8/8/8/4K2R w K -"), null);
});

test("notation says which piece moved when two could", () => {
  const note = (fen, fromRow, fromCol, toRow, toCol) => {
    const before = fromFen(fen);
    return chess.generateMoveNotation(before, chess.movePiece(before, fromRow, fromCol, toRow, toCol), { fromRow, fromCol, toRow, toCol });
  };
  assert.equal(note("7k/8/8/8/8/4K3/8/1N3N2 w - -", 7, 1, 5, 2), "Nc3");
  assert.equal(note("7k/8/8/8/8/4K3/8/1N3N2 w - -", 7, 1, 6, 3), "Nbd2");
  assert.equal(note("7k/8/8/R7/8/8/8/R3K3 w - -", 7, 0, 5, 0), "R1a3");
});

test("bot promotes to a knight when only that is checkmate", () => {
  const state = fromFen("6k1/8/8/8/6p1/8/5pPK/6BR b - -");
  const mates = ["Q", "R", "B", "N"].filter((p) => chess.isCheckmate(chess.movePiece(state, 6, 5, 7, 5, p), "white"));
  assert.deepEqual(mates, ["N"]);
  assert.deepEqual(chess.findBestMove(state, "medium"), { fromRow: 6, fromCol: 5, toRow: 7, toCol: 5, promotion: "N" });
});

test("a winning bot avoids repeating into a draw", () => {
  const states = line(fromFen("6k1/5ppp/8/8/8/8/r7/7K b - -"), "a2b2 h1g1 b2a2 g1h1 a2b2 h1g1 b2a2 g1h1 a2b2 h1g1");
  const [state, earlier] = [states.at(-1), states.slice(0, -1)];
  assert.equal(chess.drawReason(go(state, "b2a2"), states), "repetition");
  const move = chess.findBestMove(state, "medium", earlier);
  assert.equal(chess.drawReason(chess.movePiece(state, move.fromRow, move.fromCol, move.toRow, move.toCol), states), null);
});
