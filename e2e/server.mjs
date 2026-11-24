import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const fixturesDir = join(root, "e2e/fixtures");
const distDir = join(root, "dist");

// S2: the fixtures must work with no inline scripts/styles and no HTML sinks.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "frame-src 'self' http://127.0.0.1:4174",
  "require-trusted-types-for 'script'",
  "trusted-types 'none'",
].join("; ");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

function createHandler() {
  return async (request, response) => {
    let pathname;
    try {
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      pathname = decodeURIComponent(url.pathname);
    } catch {
      response.writeHead(400).end("bad request");
      return;
    }
    if (pathname === "/") {
      pathname = "/focus.html";
    }

    let base;
    let relative;
    if (pathname.startsWith("/dist/")) {
      base = distDir;
      relative = pathname.slice("/dist/".length);
    } else {
      base = fixturesDir;
      relative = pathname.slice(1);
    }

    const file = join(base, relative);
    if (!file.startsWith(base + sep)) {
      response.writeHead(403).end("forbidden");
      return;
    }

    try {
      const body = await readFile(file);
      const type = MIME[extname(file)] ?? "application/octet-stream";
      const headers = {
        "content-type": type,
        "cache-control": "no-store",
      };
      if (type.startsWith("text/html")) {
        headers["content-security-policy"] = CSP;
      }
      response.writeHead(200, headers).end(body);
    } catch {
      response.writeHead(404).end("not found");
    }
  };
}

// Port A hosts the fixtures; port B is a second origin for the E8 iframe.
const first = createServer(createHandler()).listen(4173, "127.0.0.1");
const second = createServer(createHandler()).listen(4174, "127.0.0.1");

function close() {
  first.close();
  second.close();
}

process.on("SIGTERM", close);
process.on("SIGINT", close);
