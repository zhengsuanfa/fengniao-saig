import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { config } from "./config.js";
import { makeHandler } from "../api/saig.js";
import { createArchive } from "./archive.js";
import { createInspection } from "./inspection.mjs";
const inspection = createInspection();
const offline = process.argv.includes("--offline");
const handler = offline ? null : makeHandler(undefined, undefined, createArchive());
try {
  if (!offline) config();
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
const html = new URL("../dist/index.html", import.meta.url);
const port = Number(process.env.PORT || 4316);
createServer((req, res) => {
  if (!["127.0.0.1:" + port, "localhost:" + port].includes(req.headers.host)) {
    res.writeHead(403);
    return res.end();
  }
  const path = req.url.split("?")[0];
  if (path.startsWith("/api/inspection/")) return inspection(req, res);
  if (path === "/api/saig" && handler) return handler(req, res);
  if (req.method === "GET" && (path === "/" || path === "/index.html")) {
    let content;
    try {content=readFileSync(html)} catch {res.writeHead(503);res.end("Rebuilding");return}
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Frame-Options": "DENY",
    });
    res.end(content);
    return;
  }
  res.writeHead(404);
  res.end();
}).listen(port, "127.0.0.1", () =>
  console.log("蜂鸟工作台 http://127.0.0.1:" + port),
);
