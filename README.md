# SideQuest

**A Little Collection of Games.** Quick, classic and strategic games you can play straight in the browser. No accounts, no installs.

| Game | Modes | Highlights |
| --- | --- | --- |
| **Chess** | Bot, two players | Full rules with every draw, hints when a piece is stuck, three bot strengths, undo, move history, optional 30-second turns |
| **Pong** | Computer, two players | Three difficulty levels, play to 5, 7 or 11 |
| **Snake** | One player | Speeds up as you grow, high score |
| **Tic-Tac-Toe** | Bot, two players | Three bot strengths; the hard one can't be beaten |
| **2048** | One player | Undo, best score, saves your game |
| **Breakout** | One player | Four brick layouts that keep getting faster, high score |
| **Connect Four** | Bot, two players | Three bot strengths |
| **Minesweeper** | One player | Three field sizes, safe first click, best times |
| **Word Quest** | One player | Hidden five-letter words, streaks, saves your game |
| **Memory Match** | One player | 12, 16 or 24 cards, best times |

Every game works with keyboard, mouse and touch. Theme, sound and scores are remembered in the browser.

## Run it

There is nothing to install and no build step. You need a local web server, because browsers don't load JavaScript modules from `file://`:

```bash
npm run dev      # http://localhost:4173 (needs Node 22 or newer)
```

Any static server works too, such as Live Server in VS Code.

```bash
npm test         # rules and bots for every game
npm run check    # every local link, import and registered game exists
```

## Deploy

The repository is the site: publish it as it is to any static host. All URLs are relative, so it also works from a subfolder, as on GitHub Pages. The host must redirect `/games/chess` to `/games/chess/`. GitHub Pages does this already; on Vercel, set `"trailingSlash": true`.

## How it's organised

```
index.html            homepage
css/                  base.css (design tokens, buttons), home.css, game.css
js/
  registry.js         the list of games; drives the homepage and navigation
  home.js             game cards and category filters
  quest-board.js      the board in the hero
  core/               shared: theme, sound, storage, game shell, canvas
games/<id>/
  index.html          the game's page
  engine.js           rules only: no page, no drawing, easy to test
  game.js             the interface
  style.css           the game's colours and layout
  art.svg             artwork for the homepage
tests/                engine tests
archive/              the original chess validator, no longer used
```

## Add a game

1. Copy an existing folder in `games/` and rename it. Update the title and description in its `index.html`.
2. Write the rules in `engine.js` and the interface in `game.js`. `createShell()` from `js/core/shell.js` gives you the header, stage, side panel, instructions and overlays.
3. Draw a 400 × 300 `art.svg`.
4. Add an entry to `js/registry.js`, and card colours (`.card-<id>`) to `css/home.css`.
5. Run `npm test` and `npm run check`.

To announce a game before it's ready, add `art.svg` and a registry entry with `status: "soon"`.

Games store data through `js/core/storage.js`, which keeps each game's stats and settings under its own key.

## License

Open source, for educational and personal use.
