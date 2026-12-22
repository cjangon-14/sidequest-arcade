// Pre-deploy check. SideQuest has no build step, so this verifies what would
// ship: every local link, script, stylesheet, image and import must exist, use
// a relative URL (GitHub Pages serves from a subfolder), and every registered
// game must have its files.
import { readFile, readdir, access } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { categories, games } from "../js/registry.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const problems = [];
const exists = (path) => access(path).then(() => true, () => false);

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries
    .filter((e) => !e.name.startsWith(".") && !["archive", "node_modules", "tests", "scripts"].includes(e.name))
    .map((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)])));
  return nested.flat();
}

let references = 0;
for (const file of await walk(ROOT)) {
  const name = relative(ROOT, file);
  const isHtml = file.endsWith(".html");
  if (!isHtml && !file.endsWith(".js")) continue;
  const text = await readFile(file, "utf8");
  const pattern = isHtml ? /(?:href|src)="([^"]+)"/g : /(?:from|import)\s+"([^"]+)"/g;
  for (const [, url] of text.matchAll(pattern)) {
    if (/^(https?:|#|data:)/.test(url) || name === "404.html") continue;
    references++;
    if (url.startsWith("/")) { problems.push(`${name}: "${url}" is not relative`); continue; }
    const path = url.split(/[?#]/)[0];
    const target = join(dirname(file), path.endsWith("/") ? join(path, "index.html") : path);
    if (!(await exists(target))) problems.push(`${name}: "${url}" does not exist`);
  }
}

for (const game of games) {
  const needed = game.status === "soon" ? ["art.svg"] : ["index.html", "game.js", "style.css", "art.svg"];
  for (const file of needed) {
    if (!(await exists(join(ROOT, "games", game.id, file)))) problems.push(`registry: ${game.id} is missing ${file}`);
  }
  for (const category of game.categories) {
    if (!categories.includes(category)) problems.push(`registry: ${game.id} has unknown category "${category}"`);
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`OK: ${references} local references and ${games.length} games checked.`);
