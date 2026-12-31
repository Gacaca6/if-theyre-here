// Draws the film one picture at a time: node film/render.mjs [from] [to] | node film/render.mjs still 1.5,20,40
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import playwright from "playwright-core";
const types = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", jpg: "image/jpeg", woff2: "font/woff2" };
const roots = { film: "film/", shared: "web/shared/", src: "src/" };
const server = createServer((ask, give) => {
  const [, root, ...rest] = decodeURIComponent(new URL(ask.url, "http://x").pathname).split("/");
  const file = (roots[root] || "") + rest.join("/");
  if (!roots[root] || file.includes("..") || !existsSync(file)) { give.writeHead(404); return give.end(); }
  give.writeHead(200, { "content-type": types[file.split(".").pop()] || "application/octet-stream" });
  give.end(readFileSync(file));
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const browser = await playwright.chromium.launch({ channel: "chrome", args: ["--force-color-profile=srgb"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto(`http://127.0.0.1:${server.address().port}/film/stage.html`);
const end = await page.evaluate(() => window.ready);
writeFileSync("film/cues.json", JSON.stringify(await page.evaluate(() => window.cues)));
const cdp = await page.context().newCDPSession(page);
const picture = async (t, file) => {
  await page.evaluate((at) => window.seek(at), t);
  const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 95, optimizeForSpeed: true });
  writeFileSync(file, Buffer.from(data, "base64"));
};
const FPS = 30, still = process.argv[2] === "still";
const dir = still ? "film/stills" : "film/frames";
if (still) rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
if (still) for (const [i, t] of process.argv[3].split(",").entries()) await picture(+t, `${dir}/${String(i).padStart(3, "0")}.jpg`);
else {
  const [from, to] = [Number(process.argv[2] || 0), Math.min(Number(process.argv[3] || 1e9), Math.round(end * FPS))];
  for (let i = from; i < to; i++) await picture(i / FPS, `${dir}/${String(i).padStart(5, "0")}.jpg`);
  console.log("drew", from, "to", to);
}
console.log("film is", end.toFixed(2), "s", errors.length ? [...new Set(errors)].slice(0, 5) : "no errors");
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
