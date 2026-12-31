// Publishes the five sites, each as its own Vercel project:
//   VERCEL="node path/to/vc.js" node tools/publish.mjs [finder|school|hospital|ferry|house]
// Needs .keys.json and .web.json. Secrets go to Vercel through standard input, so they are
// never in a command line, a log or a file inside dist.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { FINDER, PLACES } from "../src/ring.js";

if (!FINDER.url.startsWith("https://")) throw new Error("Run `node tools/build.mjs web` first.");
const [program, ...first] = (process.env.VERCEL || "vercel").split(" ");
const keys = JSON.parse(readFileSync(".keys.json", "utf8"));
const web = JSON.parse(readFileSync(".web.json", "utf8"));
const vercel = (id, args, input) => {
  const { status, stdout, stderr } = spawnSync(program, [...first, ...args, "--cwd", `dist/${id}`], { input, encoding: "utf8", env: { ...process.env, CI: "1" } });
  return { ok: status === 0, out: `${stdout}\n${stderr}` };
};
const must = (what, { ok, out }) => { if (!ok) throw new Error(`${what} failed:\n${out.slice(-600)}`); return out; };

for (const { id, url } of [FINDER, ...PLACES].filter((site) => !process.argv[2] || site.id === process.argv[2])) {
  const project = new URL(url).host.replace(".vercel.app", "");
  if (existsSync(`dist/${id}/public/axe-test-only.js`)) throw new Error("A test file is in dist. Build again.");
  must("Link", vercel(id, ["link", "--yes", "--project", project]));
  const values = { SIGNING_KEY: JSON.stringify(keys[id]), ...web[id], ...(id === "finder" ? {} : { PLACE: id }) };
  const there = must("Reading settings", vercel(id, ["env", "ls", "production"]));
  for (const [name, value] of Object.entries(values)) if (!there.includes(name)) must(name, vercel(id, ["env", "add", name, "production"], value));
  must("Publish", vercel(id, ["deploy", "--prod", "--yes"]));
  const { status } = await fetch(`${url}/agent-manifest.json`);
  console.log(id, url, status === 200 ? "is up" : `answers ${status}`);
}
