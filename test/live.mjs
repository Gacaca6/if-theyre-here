// Runs the whole journey against running sites, here or on the web: node test/live.mjs
import assert from "node:assert/strict";
import { FINDER, PLACES, ANSWER } from "../src/ring.js";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
mkdirSync("dist/t", { recursive: true });
writeFileSync("dist/t/post.mjs", readFileSync("web/shared/post.js", "utf8").replaceAll("./core/", "../../src/"));
const { makeCard, sendCard, collect } = await import("../dist/t/post.mjs");
const scene = `test-${crypto.randomUUID().slice(0, 12)}`;
const at = (id) => PLACES.find((p) => p.id === id).url;
const call = async (url, body) => { const r = await fetch(url, { method: "POST", body: JSON.stringify(body) }); return { status: r.status, data: await r.json() }; };
const guest = (id, path, body) => call(`${at(id)}/api/guest/${path}?scene=${scene}`, body);
let n = 0; const ok = (what, test) => { assert.ok(test, what); n += 1; console.log("ok", what); };

const draft = (name, age) => ({ name, age, from: "Danilo Marković", is: "brother", message: "We are all at Aunt Vera's. Mum is fine. Tell me you are too." });
const here = await makeCard(draft("Elena Markovic", 34));
const gone = await makeCard(draft("Peter Novak", 34));
const [a, b] = await Promise.all([sendCard(here.card, scene), sendCard(gone.card, scene)]);
ok("every place takes both cards", a.holders === 4 && b.holders === 4 && a.shown && b.shown);
ok("same words", [...a.results, ...b.results].every((r) => r.data.answer === ANSWER));
ok("same size", new Set([...a.results, ...b.results].map((r) => r.text.length)).size === 1);

const before = await collect(here.card, here.privateKey, scene);
ok("four sealed envelopes, nothing inside", before.envelopes.length === 4 && before.replies.length === 0);
let desk = await guest("school", "cards", { slip: "elna-34mk" });
ok("Jelena sees one card, still closed", desk.data.cards.length === 1 && !("message" in desk.data.cards[0]));
ok("Yousef sees none", (await guest("school", "cards", { slip: "YSUF-29HD" })).data.cards.length === 0);
ok("cannot reply before opening", (await guest("school", "answer", { slip: "ELNA-34MK", id: here.card.id, kind: "safe" })).status === 400);
desk = await guest("school", "open", { slip: "ELNA-34MK", id: here.card.id });
ok("after 'that's me' the words are there", desk.data.cards[0].message.includes("Aunt Vera"));
await guest("school", "later", { slip: "ELNA-34MK", id: here.card.id });
ok("'not now' looks like silence", (await collect(here.card, here.privateKey, scene)).replies.length === 0);
await guest("school", "answer", { slip: "ELNA-34MK", id: here.card.id, kind: "safe", text: "I have Nana's ring. See you soon." });
const after = await collect(here.card, here.privateKey, scene);
ok("the reply opens for the sender", after.replies.length === 1 && after.replies[0].text.includes("ring"));
ok("the reply names no place", !/school|halden/i.test(JSON.stringify(after.replies)));
ok("envelopes stay the same size", new Set([...before.envelopes, ...after.envelopes].map((e) => e.length)).size === 1);
ok("no reply for the other card", (await collect(gone.card, gone.privateKey, scene)).replies.length === 0);

const maria = await makeCard({ ...draft("Maria Santos", 31), from: "R.", is: "husband" });
await sendCard(maria.card, scene);
await guest("house", "afraid", { slip: "MRIA-31SN", id: maria.card.id });
ok("'I'm afraid of this person' sends nothing", (await collect(maria.card, maria.privateKey, scene)).replies.length === 0);
const staff = await call(`${at("house")}/api/desk?scene=${scene}`, {});
ok("staff are told, without a name or a message", staff.data.guests[0].worried && !JSON.stringify(staff.data).includes("husband"));

const alone = await makeCard(draft("Jelena Marković", 34));
const one = await sendCard(alone.card, scene, undefined, PLACES.slice(0, 1));
ok("asking one place alone is answered the same", one.results[0].data.answer === ANSWER && !one.shown);
ok("and she never sees that card", (await guest("school", "cards", { slip: "ELNA-34MK" })).data.cards.length === 1);
const two = await makeCard(draft("Jelena Marković", 34));
ok("two places are not enough", !(await sendCard(two.card, scene, undefined, PLACES.slice(0, 2))).shown);
ok("nobody but the finder can collect", (await call(`${at("school")}/api/envelope?scene=${scene}`, { id: here.card.id, key: here.card.key, at: Date.now(), proof: "x" })).status === 403);
const thief = await makeCard(draft("Thief", 30));
const stolen = await collect({ id: here.card.id, key: thief.card.key }, thief.privateKey, scene);
ok("a thief who knows the card's number gets nothing", stolen.replies.length === 0);
console.log(`${n} checks passed`);

process.exit(0);
