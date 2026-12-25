import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { existsSync, createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { localAPI } from "./local-api.js";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (!process.env.MOTION_SECRET && !process.env.HF_TOKEN) {
  const f = ".env.motion";
  if (!existsSync(f))
    writeFileSync(f, randomBytes(32).toString("hex"), {
      flag: "wx",
      mode: 0o600,
    });
  process.env.MOTION_SECRET = readFileSync(f, "utf8").trim();
}
const host = "127.0.0.1:4188";
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".jpg": "image/jpeg",
  ".mp3": "audio/mpeg",
  ".json": "application/json",
  ".wasm": "application/wasm",
};
const server = http.createServer(async (req, res) => {
  try {
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== "http://" + host)
    ) {
      res.writeHead(403);
      return res.end();
    }
    const path = decodeURIComponent(
      new URL(req.url, "http://" + host).pathname,
    );
    if (path === "/api/studio") return await localAPI(req, res);
    const models = path.startsWith("/models/"),
      root = resolve(models ? "models" : "dist");
    const file = resolve(
      root,
      models ? path.slice(8) : path === "/" ? "index.html" : "." + path,
    );
    if (!file.startsWith(root + sep) || !(await stat(file)).isFile())
      throw Error();
    res.setHeader(
      "Content-Type",
      types[extname(file)] || "application/octet-stream",
    );
    res.setHeader("Cache-Control", "no-cache");
    createReadStream(file)
      .on("error", () => res.destroy())
      .pipe(res);
  } catch {
    if (!res.headersSent) res.writeHead(404);
    res.end();
  }
});
server.on("error", (e) => {
  console.error(
    e.code === "EADDRINUSE"
      ? "Studio already running. Open http://" +
          host +
          " or close the other studio first."
      : e.message,
  );
  process.exitCode = 1;
});
server.listen(4188, "127.0.0.1", () =>
  console.log("Framewell ready at http://" + host),
);
