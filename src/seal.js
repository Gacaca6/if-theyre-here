// Seals a reply so that only the sender's browser can open it.
//
// Every envelope is the same size, with a reply inside or with nothing inside, and is
// sealed afresh each time it is collected. So whoever carries it cannot tell which is which.

const TEXT_BYTES = 1200;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const CURVE = { name: "ECDH", namedCurve: "P-256" };
const PURPOSE = encoder.encode("if-theyre-here reply v1");

export const toBase64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const fromBase64 = (text) => Uint8Array.from(
  atob(text.replace(/-/g, "+").replace(/_/g, "/")), (letter) => letter.charCodeAt(0),
);

/** A new pair: the public half goes on the card, the private half stays in the browser. */
export async function newKeys() {
  const pair = await crypto.subtle.generateKey(CURVE, true, ["deriveBits"]);
  return {
    publicKey: toBase64(await crypto.subtle.exportKey("raw", pair.publicKey)),
    privateKey: toBase64(await crypto.subtle.exportKey("pkcs8", pair.privateKey)),
  };
}

export async function isPublicKey(text) {
  try {
    if (typeof text !== "string" || text.length > 100) return false;
    await crypto.subtle.importKey("raw", fromBase64(text), CURVE, false, []);
    return true;
  } catch {
    return false;
  }
}

async function secretFor(privateKey, publicKey) {
  const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: publicKey }, privateKey, 256);
  const material = await crypto.subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: PURPOSE },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}

/** Seal `reply` (or null for "nothing here") to the card's public key. Always the same length. */
export async function seal(reply, publicKeyText) {
  const plain = new Uint8Array(TEXT_BYTES);
  const written = encoder.encode(JSON.stringify(reply));
  if (written.length > TEXT_BYTES - 2) throw new Error("The reply is too long to seal.");
  new DataView(plain.buffer).setUint16(0, written.length);
  plain.set(written, 2);

  const theirs = await crypto.subtle.importKey("raw", fromBase64(publicKeyText), CURVE, false, []);
  const once = await crypto.subtle.generateKey(CURVE, true, ["deriveBits"]);
  const key = await secretFor(once.privateKey, theirs);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const hidden = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, plain);
  const from = await crypto.subtle.exportKey("raw", once.publicKey);

  const envelope = new Uint8Array(65 + 12 + hidden.byteLength);
  envelope.set(new Uint8Array(from), 0);
  envelope.set(nonce, 65);
  envelope.set(new Uint8Array(hidden), 77);
  return toBase64(envelope);
}

/** Open an envelope with the private key. Null when it holds nothing. */
export async function open(envelopeText, privateKeyText) {
  const envelope = fromBase64(envelopeText);
  const mine = await crypto.subtle.importKey("pkcs8", fromBase64(privateKeyText), CURVE, false, ["deriveBits"]);
  const from = await crypto.subtle.importKey("raw", envelope.slice(0, 65), CURVE, false, []);
  const key = await secretFor(mine, from);
  const plain = new Uint8Array(await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: envelope.slice(65, 77) }, key, envelope.slice(77),
  ));
  const length = new DataView(plain.buffer).getUint16(0);
  return JSON.parse(decoder.decode(plain.slice(2, 2 + length)));
}
