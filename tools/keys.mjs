// Makes the signing keys once. Private halves stay in .keys.json, which is never committed.
import { existsSync, writeFileSync } from "node:fs";
import { newSigningKeys } from "../src/sign.js";

if (existsSync(".keys.json")) { console.log("Keys exist already. Delete .keys.json to make new ones."); process.exit(0); }
const [secret, open] = [{}, {}];
for (const who of ["finder", "school", "hospital", "ferry", "house"]) {
  const pair = await newSigningKeys();
  secret[who] = pair.privateKey;
  open[who] = pair.publicKey;
}
writeFileSync(".keys.json", JSON.stringify(secret));
writeFileSync("src/ring-keys.js", `// Public keys only. Made by tools/keys.mjs.\nexport default ${JSON.stringify(open, null, 2)};\n`);
console.log("Made", Object.keys(open).length, "key pairs.");
