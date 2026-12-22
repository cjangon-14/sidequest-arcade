// Memory Match rules. state = { cards: [{ symbol, matched }], open: [index], moves }
export const levels = {
  easy: { pairs: 6 },
  medium: { pairs: 8 },
  hard: { pairs: 12 },
};

export function shuffle(list, random = Math.random) {
  const result = list.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function createGame(level, symbols, random = Math.random) {
  const chosen = shuffle(symbols, random).slice(0, levels[level].pairs);
  return {
    cards: shuffle([...chosen, ...chosen], random).map((symbol) => ({ symbol, matched: false })),
    open: [],
    moves: 0,
  };
}

/**
 * Turn a card over. Returns "first", "match", "miss", "complete", or null when
 * the card can't be turned. After a miss both cards stay open until closeOpen().
 */
export function flip(state, index) {
  const card = state.cards[index];
  if (!card || card.matched || state.open.includes(index) || state.open.length === 2) return null;
  state.open.push(index);
  if (state.open.length === 1) return "first";

  state.moves++;
  const [a, b] = state.open.map((i) => state.cards[i]);
  if (a.symbol !== b.symbol) return "miss";
  a.matched = b.matched = true;
  state.open = [];
  return state.cards.every((c) => c.matched) ? "complete" : "match";
}

export function closeOpen(state) {
  state.open = [];
}
