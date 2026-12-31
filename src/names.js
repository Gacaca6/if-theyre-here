// Compares names that the same person may write in different ways: Yusuf, Youssef, يوسف.
//
// A match only decides who gets asked "is this you?", so it leans towards asking.
// Nobody outside the place ever learns whether anything matched.

const ARABIC = {
  ا: "a", أ: "a", إ: "i", آ: "a", ٱ: "a", ب: "b", پ: "p", ت: "t", ث: "th", ج: "j", چ: "ch", ح: "h",
  خ: "kh", د: "d", ذ: "dh", ر: "r", ز: "z", ژ: "zh", س: "s", ش: "sh", ص: "s", ض: "d", ط: "t", ظ: "z",
  ع: "a", غ: "gh", ف: "f", ق: "q", ک: "k", ك: "k", گ: "g", ل: "l", م: "m", ن: "n", ه: "h", ة: "a",
  و: "u", ؤ: "u", ي: "i", ی: "i", ى: "a", ئ: "i", ء: "",
};

const CYRILLIC = {
  а: "a", б: "b", в: "v", г: "g", ґ: "g", д: "d", е: "e", ё: "e", є: "e", ж: "zh", з: "z", и: "i", і: "i",
  ї: "i", й: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ў: "u",
  ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "i", ь: "", э: "e", ю: "iu", я: "ia",
};

const GREEK = {
  α: "a", β: "v", γ: "g", δ: "d", ε: "e", ζ: "z", η: "i", θ: "th", ι: "i", κ: "k", λ: "l", μ: "m", ν: "n",
  ξ: "x", ο: "o", π: "p", ρ: "r", σ: "s", ς: "s", τ: "t", υ: "i", φ: "f", χ: "kh", ψ: "ps", ω: "o",
};

const LATIN = { ß: "ss", æ: "ae", œ: "oe", ø: "o", đ: "d", ð: "d", þ: "th", ł: "l", ı: "i", ə: "a" };

const LETTERS = new Map(Object.entries({ ...ARABIC, ...CYRILLIC, ...GREEK, ...LATIN }));

// Words around a name that people add or leave out.
const SMALL_WORDS = new Set([
  "al", "el", "bin", "ibn", "bint", "abu", "de", "da", "di", "la", "le", "van", "von", "der", "den",
  "mr", "mrs", "ms", "miss", "dr", "the",
]);

/** The name in plain a to z, as separate words. */
export function words(name) {
  // Marks are split off and dropped before the letters are looked up. й and ї lose theirs too, which is fine here.
  const plain = String(name || "").normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase();
  let out = "";
  for (const letter of plain) out += LETTERS.has(letter) ? LETTERS.get(letter) : letter;
  // Other scripts, such as Chinese or Amharic, are kept as they are and compared letter by letter.
  // "al-Zahra" is two words, because many people write only "Zahra".
  return out.replace(/(^|\s)(al|el)[-'’]/g, "$1$2 ").replace(/['’`ʿʾ-]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** The sound of a word: spellings that are said alike come out the same. */
export function sound(word) {
  return word
    .replace(/ough|ou|oo|w/g, "u")
    .replace(/ph/g, "f")
    .replace(/sch|sh|ch|cz|tch/g, "š")
    .replace(/dj|zh|dzh|gi(?=[aou])/g, "j")
    .replace(/kh|gh|ck|q|c/g, "k")
    .replace(/th|dh/g, (pair) => pair[0])
    .replace(/x/g, "ks")
    .replace(/ts|tz|z/g, "s")
    .replace(/y|ee|ie|ei|ai|ay|e/g, "i")
    .replace(/o/g, "u")
    .replace(/h/g, "")
    .replace(/(.)\1+/gu, "$1");
}

const bones = (text) => text[0] + text.slice(1).replace(/[aiu]/g, "");

/** How alike two texts are, from 0 to 1 (Jaro-Winkler). */
export function alike(a, b) {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const reach = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const usedB = new Array(b.length).fill(false);
  const hitsA = [];
  for (let i = 0; i < a.length; i += 1) {
    for (let j = Math.max(0, i - reach); j <= Math.min(b.length - 1, i + reach); j += 1) {
      if (!usedB[j] && a[i] === b[j]) { usedB[j] = true; hitsA.push(a[i]); break; }
    }
  }
  if (!hitsA.length) return 0;
  const hitsB = [...b].filter((_, j) => usedB[j]);
  const swaps = hitsA.filter((letter, i) => letter !== hitsB[i]).length / 2;
  const n = hitsA.length;
  const jaro = (n / a.length + n / b.length + (n - swaps) / n) / 3;
  let start = 0;
  while (start < 4 && a[start] && a[start] === b[start]) start += 1;
  return jaro + start * 0.1 * (1 - jaro);
}

function wordScore(a, b) {
  if (a === b) return 1;
  // An initial fits any name that starts with it, but proves little.
  if (a.length === 1 || b.length === 1) return a[0] === b[0] ? 0.75 : 0;
  const [soundA, soundB] = [sound(a), sound(b)];
  if (!soundA || !soundB) return alike(a, b);
  if (soundA === soundB) return 0.97;
  const [bonesA, bonesB] = [bones(soundA), bones(soundB)];
  // The same consonants in the same order is strong, unless there are hardly any.
  const skeleton = bonesA === bonesB ? (bonesA.length > 2 ? 0.93 : 0.86) : 0;
  return Math.max(skeleton, alike(a, b) * 0.95, alike(soundA, soundB) * 0.95);
}

/** How well two full names fit, from 0 to 1, whatever the order of the words. */
export function nameScore(nameA, nameB) {
  const strip = (list) => {
    const kept = list.filter((word) => !SMALL_WORDS.has(word));
    return kept.length ? kept : list;
  };
  let [short, long] = [strip(words(nameA)), strip(words(nameB))];
  if (!short.length || !long.length) return 0;
  if (short.length > long.length) [short, long] = [long, short];
  const free = [...long];
  let total = 0;
  // Longest words first, so an initial cannot take the place of a full name.
  for (const word of [...short].sort((a, b) => b.length - a.length)) {
    let best = 0;
    let at = 0;
    free.forEach((other, i) => {
      const score = wordScore(word, other);
      if (score > best) { best = score; at = i; }
    });
    total += best;
    free.splice(at, 1);
  }
  const average = total / short.length;
  // One matching word out of several is a hint, not a match: "Yusuf" fits every Yusuf.
  return short.length === 1 && long.length > 1 ? average * 0.88 : average;
}

export const ASK_FROM = 0.84;

/** Should this guest be asked "is this you?" about this card? */
export function mayBe(guest, card) {
  const guestNames = [guest.name, ...(guest.aka || [])];
  const cardNames = [card.name, ...(card.aka || [])];
  let best = 0;
  for (const a of guestNames) for (const b of cardNames) best = Math.max(best, nameScore(a, b));
  if (best < ASK_FROM) return false;
  // Ages are guesses. Only a big gap rules somebody out, and only when both are given.
  if (guest.age && card.age && Math.abs(guest.age - card.age) > Math.max(8, card.age * 0.25)) return false;
  return true;
}
