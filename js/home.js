import { categories, games, isPlayable } from "./registry.js";
import { getStats } from "./core/storage.js";
import { h } from "./core/dom.js";
import { logo, settingsButtons } from "./core/header.js";
import { createQuestBoard } from "./quest-board.js";

const $ = (id) => document.getElementById(id);
const urlOf = (game) => `games/${game.id}/`;

$("site-header").append(logo("./"), settingsButtons());
createQuestBoard($("quest-board"), games.filter(isPlayable), urlOf);

function gameCard(game) {
  const tag = game.featured ? "Featured" : { new: "New", soon: "Coming soon" }[game.status];
  const record = game.record?.(getStats(game.id));
  return h("article", { class: `card card-${game.id}${game.featured ? " card-featured" : ""}` },
    h("div", { class: "card-art" },
      tag && h("span", { class: "card-tag" }, tag),
      h("img", { src: `${urlOf(game)}art.svg`, alt: "", width: 400, height: 250 })),
    h("div", { class: "card-body" },
      h("h3", {}, game.title),
      h("p", { class: "card-blurb" }, game.blurb),
      h("p", { class: "card-meta" }, `${game.categories.join(", ")} · ${game.players}`),
      h("div", { class: "card-foot" },
        isPlayable(game)
          ? h("a", { class: "btn", href: urlOf(game), "aria-label": `Play ${game.title}` }, "Play")
          : h("span", { class: "card-soon" }, "Not ready yet"),
        record && h("span", { class: "card-record" }, record))));
}

let filter = "All Games";

function renderGames() {
  const shown = games.filter((game) => filter === "All Games" || game.categories.includes(filter));
  $("game-grid").classList.toggle("filtered", filter !== "All Games");
  $("game-grid").replaceChildren(...shown.map(gameCard));
  for (const button of $("filters").children) {
    button.setAttribute("aria-pressed", String(button.textContent === filter));
  }
  return shown.length;
}

$("filters").append(...["All Games", ...categories].map((name) =>
  h("button", {
    type: "button",
    onclick: () => {
      filter = name;
      const count = renderGames();
      $("filter-status").textContent = `Showing ${count} ${count === 1 ? "game" : "games"}`;
    },
  }, name)));

$("quick-list").append(...games
  .filter((game) => isPlayable(game) && game.minutes <= 3)
  .sort((a, b) => a.minutes - b.minutes)
  .map((game) => h("li", {},
    h("a", { href: urlOf(game) },
      h("span", { class: "quick-minutes" }, `${game.minutes} min`),
      h("span", { class: "quick-title" }, game.title),
      h("span", { class: "quick-players" }, game.players)))));

renderGames();
// Coming back with the browser's Back button can restore an old page: refresh the records.
addEventListener("pageshow", (event) => { if (event.persisted) renderGames(); });
// Cards are added after load, so honour a #games link once they exist.
if (location.hash === "#games") $("games").scrollIntoView();
