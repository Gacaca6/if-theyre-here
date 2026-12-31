// What a card may say. The same check runs in the browser and at every place.
import { isPublicKey } from "./seal.js";

export const MOST_WORDS = 25;
const LIMITS = { name: 80, aka: 80, from: 60, is: 40, note: 140, message: 280 };

const clean = (value, most) => String(value ?? "")
  .normalize("NFC").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, most);

export function countWords(text) {
  const plain = String(text || "").trim();
  if (!plain) return 0;
  // Languages written without spaces are counted by the reader's own word rules.
  const parts = [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(plain)];
  return parts.filter((part) => part.isWordLike).length;
}

/** Tidy a draft and say what is missing. Returns { card } or { reason, field }. */
export function checkDraft(draft) {
  const age = Number.parseInt(draft.age, 10);
  const card = {
    name: clean(draft.name, LIMITS.name),
    aka: (Array.isArray(draft.aka) ? draft.aka : []).slice(0, 6).map((n) => clean(n, LIMITS.aka)).filter(Boolean),
    age: age > 0 && age < 120 ? age : null,
    note: clean(draft.note, LIMITS.note),
    from: clean(draft.from, LIMITS.from),
    is: clean(draft.is, LIMITS.is),
    message: clean(draft.message, LIMITS.message),
  };
  if (!card.name) return { field: "name", reason: "Who is the card for?" };
  if (!card.from) return { field: "from", reason: "Write your name, so they know who is asking." };
  if (!card.message) return { field: "message", reason: "Write a few words for them." };
  const words = countWords(card.message);
  if (words > MOST_WORDS) return { field: "message", reason: `The message has ${words} words. A card holds ${MOST_WORDS}.` };
  return { card };
}

/** Check a card that arrived at a place. Null when it is not a card we can take. */
export async function readCard(sent) {
  if (!sent || typeof sent !== "object") return null;
  const { card } = checkDraft(sent);
  if (!card || !/^[\w-]{22}$/.test(sent.id || "") || !(await isPublicKey(sent.key))) return null;
  return { id: sent.id, key: sent.key, ...card };
}

/** One fixed way to write a card down, so that every place signs the same thing. */
export const asText = (card) => JSON.stringify([
  card.id, card.key, card.name, card.aka, card.age, card.note, card.from, card.is, card.message,
]);
