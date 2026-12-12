import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";

const host = "127.0.0.1";
const port = Number(process.env.RL_SMOKE_PORT ?? "4173");
const pagesBase = "/Rocket-Laboratory/";
const root = fileURLToPath(new URL("../dist/root/", import.meta.url));
const pages = fileURLToPath(new URL("../dist/pages/", import.meta.url));
const mimeTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".wasm", "application/wasm"],
  [".json", "application/json; charset=utf-8"],
  [".webmanifest", "application/manifest+json; charset=utf-8"],
  [".png", "image/png"],
]);

const server = createServer(async (request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }

  try {
    const url = new URL(request.url ?? "/", "http://localhost");
    const pathname = decodeURIComponent(url.pathname);
    const isPages = pathname.startsWith(pagesBase);
    const directory = isPages ? pages : root;
    const resource = pathname.slice(isPages ? pagesBase.length : 1);
    const filename = resolve(directory, resource || "index.html");
    const inside = relative(directory, filename);
    const mimeType = mimeTypes.get(extname(filename));
    if (!mimeType || isAbsolute(inside) || inside === ".." || inside.startsWith(".." + sep)) {
      response.writeHead(404).end();
      return;
    }
    const bytes = await readFile(filename);
    const headers = { "Content-Type": mimeType, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
    if (resource === "rl-sw.js" || resource === "offline-release.json") headers["Cache-Control"] = "no-cache";
    if ((resource === "cpu-check.html" || resource === "gpu-check.html") && url.searchParams.get("isolated") === "1") {
      headers["Cross-Origin-Opener-Policy"] = "same-origin";
      headers["Cross-Origin-Embedder-Policy"] = "require-corp";
    }
    if (extname(filename) === ".js") headers["Cross-Origin-Embedder-Policy"] = "require-corp";
    response.writeHead(200, headers);
    response.end(request.method === "HEAD" ? undefined : bytes);
  } catch (error) {
    if (error instanceof URIError) {
      response.writeHead(400).end();
      return;
    }
    response.writeHead(error?.code === "ENOENT" ? 404 : 500).end();
  }
});

server.listen(port, host, () => console.log("Static preview: http://" + host + ":" + port));
