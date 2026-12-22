// The loot: twelve pictures on a 48x48 grid. Shapes differ as much as colours
// do, so no pair depends on telling colours apart.
const svg = (body) => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;

export const loot = {
  key: svg('<circle cx="24" cy="14" r="8" fill="none" stroke="#d8492a" stroke-width="6"/><path fill="#d8492a" d="M21 22h6v22h-6zM27 30h8v5h-8zM27 38h8v5h-8z"/>'),
  potion: svg('<path fill="#1d5a54" d="M18 5h12v5h-2v8l12 20c2 4 0 6-3 6H11c-3 0-5-2-3-6l12-20v-8h-2z"/><path fill="#a5d3c7" d="M17 29h14l6 10H11z"/>'),
  sword: svg('<path fill="#615c50" d="M36 4h8v8L22 34l-8-8z"/><path fill="#d8492a" d="M8 24l16 16-4 4L4 28z"/><path fill="#22211d" d="M12 32l4 4-8 8-4-4z"/>'),
  crown: svg('<path fill="#e9b440" d="M4 12l10 10L24 6l10 16 10-10-4 28H8z"/><path fill="#d8492a" d="M20 26h8v8h-8z"/>'),
  mushroom: svg('<path fill="#d8492a" d="M4 26C4 12 13 5 24 5s20 7 20 21z"/><path fill="#22211d" d="M17 26h14v14c0 3-2 4-4 4h-6c-2 0-4-1-4-4z"/><path fill="#fffaf0" d="M12 15h7v7h-7zM27 11h7v7h-7z"/>'),
  gem: svg('<path fill="#3b8077" d="M12 8h24l9 12-21 24L3 20z"/><path fill="#a5d3c7" d="M16 20h16l-8 18z"/>'),
  moon: svg('<path fill="#8d2f4a" d="M30 4C16 5 7 14 7 25c0 12 9 20 20 20 7 0 13-3 16-8-13 2-22-5-22-16 0-7 3-13 9-17z"/>'),
  leaf: svg('<path fill="#6f9440" d="M42 5C20 5 7 14 7 28c0 4 1 7 3 9C24 40 42 33 42 5z"/><path fill="none" stroke="#22211d" stroke-width="4" d="M5 44C12 31 20 23 31 16"/>'),
  bolt: svg('<path fill="#e9b440" stroke="#22211d" stroke-width="3" stroke-linejoin="round" d="M28 4L9 27h12l-3 17 20-25H26z"/>'),
  ghost: svg('<path fill="#22211d" d="M8 44V22C8 11 15 4 24 4s16 7 16 18v22l-6-5-5 5-5-5-5 5-5-5z"/><path fill="#fffaf0" d="M15 18h6v8h-6zM27 18h6v8h-6z"/>'),
  shield: svg('<path fill="#1d5a54" d="M6 7h36v16c0 11-8 18-18 22C14 41 6 34 6 23z"/><path fill="#e9b440" d="M21 7h6v38h-6zM6 18h36v6H6z"/>'),
  heart: svg('<path fill="#f0704f" d="M24 44L5 25V12h6V6h9v5h8V6h9v6h6v13z"/>'),
};
