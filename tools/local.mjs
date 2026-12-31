// Runs all five sites on this computer, with a real Postgres inside this one process:
//   node tools/build.mjs local && node tools/local.mjs
// The helper answers from a small script unless MODEL_KEY is set.
import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { finderApi } from "../src/hub.js";
import { placeApi } from "../src/place.js";
import { FINDER, PLACES } from "../src/ring.js";
import { GuestList, Inbox, countCall, finderSetup, placeSetup } from "../src/store.js";
import { standIn } from "./stand-in-model.mjs";

process.chdir(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const keys = JSON.parse(readFileSync(".keys.json", "utf8"));
const db = new PGlite();
await db.waitReady;
for (const place of PLACES) for (const line of placeSetup(place.id, { door: "local", desk: "local" })) await db.exec(line);
for (const line of finderSetup("local")) await db.exec(line);

/** Every query runs as the user it would sign in as on the web, so a forbidden read fails here too. */
export const as = (user) => (text, values = []) => db.transaction(async (one) => {
  await one.exec(`SET LOCAL ROLE ${user}`);
  return (await one.query(text, values)).rows;
});

const who = (request) => request.headers.get("x-who") || "local";
const finder = {
  signingKey: keys.finder, who, meter: (day, person) => countCall(as("finder_door"), day, person),
  model: { url: process.env.MODEL_URL || "https://api.otari.ai/api/v1", key: process.env.MODEL_KEY, name: process.env.MODEL_NAME },
};
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".hocon": "text/plain", ".png": "image/png" };

function site(folder, port, api) {
  const { headers } = JSON.parse(readFileSync(`dist/${folder}/vercel.json`, "utf8"));
  createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    try {
      if (/^\/(api|v1)\//.test(url.pathname)) {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const request = new Request(url, { method: req.method, headers: Object.entries(req.headers).filter(([name]) => !name.startsWith(":")), body: ["GET", "HEAD", "OPTIONS"].includes(req.method) ? undefined : Buffer.concat(chunks) });
        const response = await api(request);
        res.writeHead(response.status, Object.fromEntries(response.headers));
        if (response.body) for await (const chunk of response.body) res.write(chunk);
        return res.end();
      }
      let file = path.join("dist", folder, "public", decodeURIComponent(url.pathname));
      if (!file.startsWith(path.join("dist", folder))) throw new Error("outside");
      if (statSync(file).isDirectory()) file = path.join(file, "index.html");
      const extra = {};
      for (const rule of headers) if (new RegExp(`^${rule.source}$`).test(url.pathname)) for (const { key, value } of rule.headers) extra[key] = value;
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", ...extra, "Cache-Control": "no-store" });
      return res.end(readFileSync(file));
    } catch (error) {
      if (error.code !== "ENOENT") console.error(url.pathname, error.message);
      res.writeHead(error.code === "ENOENT" ? 404 : 500).end();
    }
    return undefined;
  }).listen(port, "127.0.0.1");
}

const portOf = (url) => Number(new URL(url).port);
site("finder", portOf(FINDER.url), async (request) => {
  if (!finder.model.key && request.method === "POST" && request.url.includes("/v1/chat")) return standIn(await request.json());
  return finderApi(request, finder);
});
for (const place of PLACES) {
  site(place.id, portOf(place.url), (request) => placeApi(request, {
    place: place.id, signingKey: keys[place.id], who,
    inbox: (world) => new Inbox(as(`${place.id}_door`), place.id, world),
    guestList: (world) => new GuestList(as(`${place.id}_desk`), place.id, world),
  }));
}
console.log("Ready:", FINDER.url);
