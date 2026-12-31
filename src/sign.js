// Signatures between the places, so nobody has to trust the sender or the finder's word.
import { toBase64, fromBase64 } from "./seal.js";

const KIND = { name: "ECDSA", namedCurve: "P-256" };
const HOW = { name: "ECDSA", hash: "SHA-256" };
const bytes = (text) => new TextEncoder().encode(text);

export async function newSigningKeys() {
  const pair = await crypto.subtle.generateKey(KIND, true, ["sign", "verify"]);
  return {
    publicKey: toBase64(await crypto.subtle.exportKey("raw", pair.publicKey)),
    privateKey: toBase64(await crypto.subtle.exportKey("pkcs8", pair.privateKey)),
  };
}

/** Always 64 bytes, so every receipt has the same length. */
export async function sign(text, privateKey) {
  const key = await crypto.subtle.importKey("pkcs8", fromBase64(privateKey), KIND, false, ["sign"]);
  return toBase64(await crypto.subtle.sign(HOW, key, bytes(text)));
}

export async function verify(text, signature, publicKey) {
  try {
    const key = await crypto.subtle.importKey("raw", fromBase64(publicKey), KIND, false, ["verify"]);
    return await crypto.subtle.verify(HOW, key, fromBase64(signature), bytes(text));
  } catch {
    return false;
  }
}

export async function hash(text) {
  return toBase64(await crypto.subtle.digest("SHA-256", bytes(text)));
}
