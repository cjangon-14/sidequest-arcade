// Tiny static server for local development. No dependencies.
// Serves the site under /sidequest-arcade/ too, to mirror GitHub Pages.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = normalize(fileURLToPath(new URL("..", import.meta.url)));
const PORT = Number(process.env.PORT) || 4173;
const PREFIX = "/sidequest-arcade";
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  const send = (code, body, headers = {}) => {
    res.writeHead(code, { "Cache-Control": "no-store", ...headers });
    res.end(body);
  };
  try {
    let path = decodeURIComponent(pathname);
    if (path === PREFIX || path.startsWith(PREFIX + "/")) path = path.slice(PREFIX.length) || "/";
    let file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) return send(403, "Forbidden");
    if ((await stat(file)).isDirectory()) {
      if (!pathname.endsWith("/")) return send(301, "", { Location: pathname + "/" });
      file = join(file, "index.html");
    }
    send(200, await readFile(file), { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
  } catch {
    send(404, await readFile(join(ROOT, "404.html")).catch(() => "Not found"), { "Content-Type": TYPES[".html"] });
  }
});

// If the port is taken, try the next few before giving up.
let port = PORT;
server.on("error", (error) => {
  if (error.code !== "EADDRINUSE" || port >= PORT + 10) throw error;
  console.log(`Port ${port} is already in use, trying ${port + 1}`);
  server.listen(++port, "127.0.0.1");
});
server.on("listening", () => console.log(`SideQuest running at http://localhost:${port}`));
server.listen(port, "127.0.0.1");
