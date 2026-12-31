// Puts together the finder's site and one site for each place, each ready to publish on its own.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

const WEB = {
  finder: "https://if-theyre-here.vercel.app", school: "https://halden-school-gym.vercel.app", hospital: "https://riverside-hospital-demo.vercel.app",
  ferry: "https://ferry-terminal-two.vercel.app", house: "https://the-quiet-house-refuge.vercel.app",
};
const LOCAL = Object.fromEntries(Object.keys(WEB).map((id, i) => [id, `http://localhost:${4100 + i}`]));
const address = process.argv[2] === "web" ? WEB : LOCAL;
writeFileSync("src/address.js", `// Where each site lives. tools/build.mjs writes this for local runs or for the web.\nexport const ADDRESS = ${JSON.stringify(address, null, 2)};\n`);
const { FINDER, PLACES } = await import("../src/ring.js");
import { parseHocon } from "../vendor/runtime/hocon.js";

const out = "dist";
rmSync(out, { recursive: true, force: true });
const SHARED = ["card.js", "seal.js", "sign.js", "names.js", "ring.js", "ring-keys.js", "address.js"];
const text = (file) => readFileSync(file, "utf8");
const fill = (source, values) => source.replace(/\{\{(\w+)\}\}/g, (all, name) => {
  if (!(name in values)) throw new Error(`Nothing to put in {{${name}}}`);
  return values[name];
});

const headers = (network) => {
  const sites = [FINDER.url, ...PLACES.map((place) => place.url)].join(" ");
  const policy = (framedBy) => `default-src 'self'; script-src 'self' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ${sites} https:; frame-src 'self' ${sites}; frame-ancestors ${framedBy}; base-uri 'self'; form-action 'self'`;
  const put = (source, values) => ({ source, headers: Object.entries(values).map(([key, value]) => ({ key, value })) });
  return [
    put("/(.*)", {
      "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
"Content-Security-Policy": policy(`'self' ${sites}`),
    }),
    // Any site's helper may ask for our public facts. No other site may frame a page with buttons on it.
    put("/bridge/(.*)", { "Content-Security-Policy": policy("*") }),
    put(`/(agent-manifest|${network}.network|links|agent-mcp).json`, { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-cache" }),
    put("/.well-known/(.*)", { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-cache" }),
    put("/fonts/(.*)", { "Cache-Control": "public, max-age=31536000, immutable" }),
    put("/runtime/sandbox-worker.js", { "Content-Security-Policy": "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }),
  ];
};

function site(folder, source, network, values) {
  const to = path.join(out, folder, "public");
  mkdirSync(to, { recursive: true });
  cpSync("web/shared", to, { recursive: true });
  cpSync("vendor/runtime", path.join(to, "runtime"), { recursive: true });
  mkdirSync(path.join(to, "core"), { recursive: true });
  for (const file of SHARED) cpSync(path.join("src", file), path.join(to, "core", file));
  for (const file of readdirSync(source, { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue;
    const from = path.join(file.parentPath, file.name);
    const name = path.relative(source, from).replace("NETWORK", network);
    mkdirSync(path.dirname(path.join(to, name)), { recursive: true });
    if (/\.(html|js|css|json|hocon|svg|txt|webmanifest)$/.test(file.name)) writeFileSync(path.join(to, name), fill(text(from), values));
    else cpSync(from, path.join(to, name));
  }
  writeFileSync(path.join(to, "links.json"), JSON.stringify({ version: 1, networks: { [network]: {} } }));
  if (existsSync(path.join(to, `${network}.hocon`))) {
    const manifest = path.join(to, "agent-manifest.json");
    const about = JSON.parse(text(manifest));
    about.networks[0].sample_queries = parseHocon(text(path.join(to, `${network}.hocon`))).metadata.sample_queries;
    writeFileSync(manifest, JSON.stringify(about, null, 2));
    execFileSync(process.execPath, ["vendor/scripts/build_network.mjs", path.join(to, `${network}.hocon`), "--manifest", path.join(to, "agent-manifest.json"), "--runtime", path.join(to, "runtime")], { stdio: ["ignore", "pipe", "inherit"], encoding: "utf8" }).split("\n").filter((line) => /WARNING|ERROR/.test(line)).forEach((line) => console.log(folder, line));
  }
  // The server side: one function, its code, and what Vercel should do with both.
  const home = path.join(out, folder);
  mkdirSync(path.join(home, "api"), { recursive: true });
  cpSync(`web-functions/${folder === "finder" ? "finder" : "place"}.js`, path.join(home, "api/index.js"));
  cpSync("src", path.join(home, "src"), { recursive: true });
  const { version } = JSON.parse(text("node_modules/@neondatabase/serverless/package.json"));
  writeFileSync(path.join(home, "package.json"), JSON.stringify({ private: true, type: "module", engines: { node: "22.x" }, dependencies: { "@neondatabase/serverless": version } }, null, 2));
  writeFileSync(path.join(home, "vercel.json"), JSON.stringify({
    framework: null, buildCommand: "", outputDirectory: "public",
    functions: { "api/index.js": { maxDuration: folder === "finder" ? 60 : 15 } },
    rewrites: ["api", "v1"].map((part) => ({ source: `/${part}/:path*`, destination: `/api/index?at=/${part}/:path*` })),
    headers: headers(network),
  }, null, 2));
}

const labels = Object.fromEntries(PLACES.map((place) => [`${place.url}/${place.network}`, place.name]));
site("finder", "web/hub", "if_theyre_here", {
  FINDER_URL: FINDER.url,
  PARTNER_LABELS: JSON.stringify(labels),
  PARTNER_TOOLS: Object.keys(labels).map((url) => JSON.stringify(url)).join(", "),
  PARTNER_ORIGINS: JSON.stringify(PLACES.map((place) => place.url)),
  PARTNER_LIST: Object.entries(labels).map(([url, name]) => `${name}: ${url}`).join("; "),
});

const { ABOUT } = await import("../web/about.js");
for (const place of PLACES) {
  const about = ABOUT[place.id];
  site(place.id, "web/place", place.network, {
    ID: place.id, NAME: place.name, KIND: place.kind, URL: place.url, NETWORK: place.network, FINDER_URL: FINDER.url,
    LINE: about.line, FACTS: JSON.stringify(about), THEME: about.theme,
  });
}
console.log("Built", PLACES.length + 1, "sites.");
