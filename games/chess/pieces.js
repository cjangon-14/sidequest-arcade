// SideQuest's own chess set, drawn on a 45x45 grid. "body" shapes are filled
// with the side's colour; "mark" is the detail cut into them.
const BASE = '<path d="M9 35h27v6H9z"/>';

const shapes = {
  p: { body: '<path d="M17 21h11l-1.5 3c.8 5 3 8 5.5 11H13c2.5-3 4.7-6 5.5-11z"/><circle cx="22.5" cy="14.5" r="6.5"/>' },
  r: { body: '<path d="M11 7h5v4h4V7h5v4h4V7h5v10l-4 3v15H15V20l-4-3z"/>', mark: '<path d="M15 20h15"/>' },
  n: { body: '<path d="M13 35c0-8 9-9 9.5-15l-6 3.5-3 .5-4-3.5L16 11l1-6 5 4c9 1 13 10 11.5 26z"/>', mark: '<path d="M19 13.5h1.5M28 15c2 4 2.5 9 2 14"/>' },
  b: { body: '<path d="M22.5 8c6 5 8 9.5 8 13.5 0 3.5-1.5 5.5-3.5 7.5l2 6H16l2-6c-2-2-3.5-4-3.5-7.5 0-4 2-8.5 8-13.5z"/><circle cx="22.5" cy="6.5" r="2.8"/>', mark: '<path d="M23 21l4.5-6"/>' },
  q: { body: '<path d="M8 13l7 8 2.3-12 5.2 11 5.2-11L30 21l7-8-4.5 22h-20z"/><circle cx="8" cy="11.5" r="2.5"/><circle cx="17.3" cy="7.5" r="2.5"/><circle cx="27.7" cy="7.5" r="2.5"/><circle cx="37" cy="11.5" r="2.5"/>', mark: '<path d="M13 29h19"/>' },
  k: { body: '<path d="M20.5 3h4v4h4v4h-4v5h-4v-5h-4V7h4z"/><path d="M9.5 21c0-6 8.5-7.5 13-2 4.5-5.5 13-4 13 2 0 5-4 8-5 14h-16c-1-6-5-9-5-14z"/>', mark: '<path d="M22.5 20v9"/>' },
};

const names = { p: "pawn", r: "rook", n: "knight", b: "bishop", q: "queen", k: "king" };

export const isWhitePiece = (piece) => /[A-Z]/.test(piece);
export const pieceName = (piece) => `${isWhitePiece(piece) ? "white" : "black"} ${names[piece.toLowerCase()]}`;

export function pieceSvg(piece) {
  const { body, mark = "" } = shapes[piece.toLowerCase()];
  return `<svg class="piece ${isWhitePiece(piece) ? "piece-white" : "piece-black"}" viewBox="0 0 45 45" aria-hidden="true">` +
    `<g class="piece-body">${body}${BASE}</g><g class="piece-mark">${mark}</g></svg>`;
}
