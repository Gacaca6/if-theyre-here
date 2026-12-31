// Makes the boxes and the database users once, on the web database.
//   OWNER_URL=postgres://… node tools/database.mjs
// Writes one address for each user to .web.json, which is never committed.
import { existsSync, writeFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { finderSetup, placeSetup } from "../src/store.js";
import { PLACES } from "../src/ring.js";

if (!process.env.OWNER_URL) throw new Error("OWNER_URL is missing");
if (existsSync(".web.json")) throw new Error(".web.json is here already. The users have been made.");
const owner = neon(process.env.OWNER_URL);
const password = () => [...crypto.getRandomValues(new Uint8Array(24))].map((n) => n.toString(16).padStart(2, "0")).join("");
const as = (user, secret) => { const url = new URL(process.env.OWNER_URL); url.username = user; url.password = secret; return url.href; };

const made = { finder: { DOOR_URL: password() }, ...Object.fromEntries(PLACES.map(({ id }) => [id, { DOOR_URL: password(), DESK_URL: password() }])) };
const lines = [...finderSetup(made.finder.DOOR_URL), ...PLACES.flatMap(({ id }) => placeSetup(id, { door: made[id].DOOR_URL, desk: made[id].DESK_URL }))];
for (const line of lines) await owner.query(line);
for (const [id, urls] of Object.entries(made)) {
  urls.DOOR_URL = as(`${id}_door`, urls.DOOR_URL);
  if (urls.DESK_URL) urls.DESK_URL = as(`${id}_desk`, urls.DESK_URL);
}
writeFileSync(".web.json", JSON.stringify(made));
console.log("Made the boxes and", Object.keys(made).length * 2 - 1, "users.");
