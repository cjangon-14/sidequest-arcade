/**
 * The hero's board: a winding side path with a stop for every game.
 * The pawn walks to whichever stop you point at; the stops are real links.
 */
import { h } from "./core/dom.js";

const CELL = 60;
const COLUMNS = 9;
const ROWS = 5;
const STOP = 88;
const SVG = "http://www.w3.org/2000/svg";

// Walk the rows back and forth, joined by single tiles at alternating ends.
const path = [];
for (let row = 0; row < ROWS; row++) {
  const leftward = row % 4 >= 2;
  if (row % 2) path.push([leftward ? 0 : COLUMNS - 1, row]);
  else for (let i = 0; i < COLUMNS; i++) path.push([leftward ? COLUMNS - 1 - i : i, row]);
}

function svg(tag, attributes, ...children) {
  const el = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  el.append(...children);
  return el;
}

export function createQuestBoard(container, games, urlOf) {
  const centre = (index) => path[index].map((n) => n * CELL + CELL / 2);
  const caption = h("p", { class: "quest-caption", "aria-hidden": "true" });
  const idle = "Every stop is a game. Pick one.";
  caption.textContent = idle;

  // The pawn's place on the path, and where it is heading.
  let at = 0;
  let target = 0;
  let timer = null;
  const pawn = svg("g", { class: "quest-pawn" });
  pawn.innerHTML = '<path d="M-15 20h30v9h-30zM-9 20C-4 10-4 4-6 0H6C4 4 4 10 9 20z" fill="#22211d"/><circle cy="-8" r="12" fill="#22211d"/><path d="M-15 20h30v3h-30z" fill="#f0704f"/>';
  const place = (index, hop) => {
    const [x, y] = centre(index);
    pawn.style.transform = `translate(${x}px, ${y - 14 - hop}px)`;
  };
  const step = () => {
    if (at === target) {
      clearInterval(timer);
      timer = null;
      place(at, 0);
      return;
    }
    at += Math.sign(target - at);
    place(at, at % 2 ? 8 : 0);
  };
  const walkTo = (index) => {
    target = index;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { at = index; place(at, 0); return; }
    timer ??= setInterval(step, 90);
  };

  const spacing = (path.length - 1) / games.length;
  const stops = games.map((game, i) => {
    // The pawn waits one tile before the stop, so it never covers the picture.
    const index = Math.round(spacing * (i + 1)) - (i === games.length - 1 ? 1 : 0);
    const [x, y] = centre(index);
    const size = STOP - 12;
    const link = svg("a", { href: urlOf(game), class: "quest-stop", "aria-label": `Play ${game.title}` },
      svg("rect", { class: "frame", x: x - STOP / 2, y: y - STOP / 2, width: STOP, height: STOP }),
      svg("image", { href: `${urlOf(game)}art.svg`, x: x - size / 2, y: y - size / 2, width: size, height: size, preserveAspectRatio: "xMidYMid slice" }));
    const enter = () => {
      walkTo(Math.max(0, index - 1));
      caption.textContent = `${game.title}. ${game.players}, about ${game.minutes} min.`;
    };
    const leave = () => { caption.textContent = idle; };
    link.addEventListener("pointerenter", enter);
    link.addEventListener("focus", enter);
    link.addEventListener("pointerleave", leave);
    link.addEventListener("blur", leave);
    return link;
  });

  const tiles = path.map(([column, row], i) =>
    svg("rect", { class: `quest-tile${i % 2 ? " odd" : ""}`, x: column * CELL + 2, y: row * CELL + 2, width: CELL - 4, height: CELL - 4 }));

  place(0, 0);
  container.append(
    svg("svg", { viewBox: `-14 -16 ${COLUMNS * CELL + 28} ${ROWS * CELL + 32}`, role: "group", "aria-label": "Games on the quest board" }, ...tiles, ...stops, pawn),
    caption,
  );
}
