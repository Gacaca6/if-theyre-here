// Sending a card and collecting its replies. This all runs in the sender's browser, so the
// finder's own server is never given a name or a message.
import { ANSWER, ENOUGH, FINDER, PLACES } from "./core/ring.js";
import { asText, checkDraft } from "./core/card.js";
import { newKeys, open, toBase64 } from "./core/seal.js";
import { hash } from "./core/sign.js";

async function post(url, body) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const text = await response.text();
  return { ok: response.ok, status: response.status, text, data: text ? JSON.parse(text) : {} };
}

/** Finish a draft: it gets a number of its own and a key that only this browser holds. */
export async function makeCard(draft) {
  const { card, ...refusal } = checkDraft(draft);
  if (!card) return refusal;
  const keys = await newKeys();
  const id = toBase64(crypto.getRandomValues(new Uint8Array(16)));
  return { card: { id, key: keys.publicKey, ...card }, privateKey: keys.privateKey };
}

/**
 * Give the same card to every place, then show each of them that the others hold it too.
 * `onAnswer(placeId, result)` is called as each place answers.
 */
export async function sendCard(card, scene, onAnswer = () => {}, places = PLACES) {
  const hashed = await hash(asText(card));
  const results = await Promise.all(places.map(async (place) => {
    const started = performance.now();
    let result;
    try {
      const sent = await post(`${place.url}/api/cards?scene=${scene}`, card);
      result = { place, ...sent, ms: Math.round(performance.now() - started), took: sent.ok && sent.data.answer === ANSWER };
    } catch {
      result = { place, ok: false, took: false, data: {}, text: "" };
    }
    onAnswer(place.id, result);
    return result;
  }));
  const receipts = Object.fromEntries(results.filter((r) => r.took).map((r) => [r.place.id, r.data.receipt]));
  const holders = Object.keys(receipts).length;
  const held = await Promise.all(results.filter((r) => r.took).map((r) => post(`${r.place.url}/api/held?scene=${scene}`, { id: card.id, hash: hashed, receipts }).catch(() => ({ data: {} }))));
  return { results, holders, shown: holders >= ENOUGH && held.some((h) => h.data.held) };
}

/** Collect an envelope from every place and open the ones that hold something. */
export async function collect(card, privateKey, scene) {
  const { ok, data } = await post(`${FINDER.url}/api/collect?scene=${scene}`, { id: card.id, key: card.key });
  if (!ok) throw new Error(data.error || "The places could not be reached.");
  const opened = await Promise.all(data.envelopes.map((envelope) => open(envelope, privateKey).catch(() => null)));
  return { envelopes: data.envelopes, replies: opened.filter(Boolean) };
}
