const icon = (body) =>
  `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${body}</svg>`;

export const icons = {
  sun: icon('<path d="M8 8h8v8H8z"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1"/>'),
  moon: icon('<path d="M10 3a9 9 0 1 0 11 11 8 8 0 0 1-11-11z"/>'),
  soundOn: icon('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9v6M21 6v12"/>'),
  soundOff: icon('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 10l4 4M21 10l-4 4"/>'),
  back: icon('<path d="M20 12H5M11 5l-7 7 7 7"/>'),
};

// The mark: a stepped side path that leaves the road and ends at a flag.
export const logoMark =
  '<svg class="logo-mark" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><path fill="currentColor" d="M2 24h6v6H2zM9 24h6v6H9zM9 17h6v6H9zM16 17h6v6h-6z"/><path fill="var(--coral)" d="M16 2h3v14h-3zM19 2h11l-4 4 4 4H19z"/></svg>';
