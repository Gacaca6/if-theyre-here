// Does a place take longer over somebody who is there? Fifty cards each way, in mixed order:
//   node test/timing.mjs      (needs the sites running)
import { PLACES } from "../src/ring.js";
import { newKeys, toBase64 } from "../src/seal.js";

const place = PLACES[0];
const { publicKey: key } = await newKeys();
const times = { there: [], not: [] };
const ask = async (name) => {
  const card = { id: toBase64(crypto.getRandomValues(new Uint8Array(16))), key, name, age: 34, aka: [], note: "", from: "Danilo", is: "brother", message: "We are safe." };
  const started = performance.now();
  const response = await fetch(`${place.url}/api/cards?scene=timing-${Math.floor(started / 4000)}-000`, { method: "POST", headers: { "x-who": crypto.randomUUID() }, body: JSON.stringify(card) });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  await response.text();
  return performance.now() - started;
};
for (let i = 0; i < 10; i += 1) await ask("Warming Up");
for (let i = 0; i < 50; i += 1) {
  for (const who of Math.random() < 0.5 ? ["there", "not"] : ["not", "there"]) times[who].push(await ask(who === "there" ? "Jelena Marković" : "Vesna Kovačević"));
}
// Shuffle the labels many times: how often does chance alone give a gap this big?
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const gap = Math.abs(middle(times.there) - middle(times.not));
const all = [...times.there, ...times.not];
let bigger = 0;
for (let i = 0; i < 4000; i += 1) {
  for (let j = all.length - 1; j > 0; j -= 1) { const k = Math.floor(Math.random() * (j + 1)); [all[j], all[k]] = [all[k], all[j]]; }
  if (Math.abs(middle(all.slice(0, 50)) - middle(all.slice(50))) >= gap) bigger += 1;
}
console.log(`There: ${middle(times.there).toFixed(1)} ms. Not there: ${middle(times.not).toFixed(1)} ms. A gap this big comes by chance ${Math.round(bigger / 40)}% of the time.`);
process.exit(bigger / 4000 < 0.01 ? 1 : 0);
