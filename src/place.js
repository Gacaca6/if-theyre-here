// One place: a shelter, a hospital, a refuge. Each is its own site with its own two boxes.
//
// The Inbox holds cards. The GuestList holds people. The code that takes a card is given the
// Inbox only, and signs in to the database as somebody who may not read the GuestList.
import { ANSWER, ENOUGH, FINDER, PLACES } from "./ring.js";
import { asText, readCard } from "./card.js";
import { body, json, open, scene } from "./http.js";
import { hash, sign, verify } from "./sign.js";
import { isPublicKey, seal } from "./seal.js";
import { mayBe } from "./names.js";

// ---- For the person outside ------------------------------------------------------------

/** Take a card. Look at what this is given: there is no guest list in reach. */
async function takeCard(request, inbox, privateKey, placeId, who, world) {
  const card = await readCard(await body(request));
  if (!card) return json({ error: "This card is not filled in properly." }, 400, open);
  const hashed = await hash(asText(card));
  if (!(await inbox.put(card, hashed, who))) return json({ error: "That is a lot of cards for one day. Please try again tomorrow." }, 429, open);
  return json({ answer: ANSWER, receipt: await sign(`held:${world}:${placeId}:${hashed}`, privateKey) }, 200, open);
}

/** Show the card inside only once enough other places have signed that they hold it too. */
async function cardIsHeld(request, inbox, world) {
  const { id, hash: hashed, receipts } = (await body(request)) || {};
  let holders = 0;
  for (const place of PLACES) {
    const receipt = receipts?.[place.id];
    if (typeof receipt === "string" && await verify(`held:${world}:${place.id}:${hashed}`, receipt, place.key)) holders += 1;
  }
  if (holders < ENOUGH) return json({ held: false }, 200, open);
  await inbox.release(String(id), String(hashed));
  return json({ held: true }, 200, open);
}

/** Hand the finder a sealed envelope, with a reply in it or with nothing in it. */
async function giveEnvelope(request, inbox, guestList, placeId) {
  const { id, key, at, proof } = (await body(request)) || {};
  const fresh = Math.abs(Date.now() - Number(at)) < 60_000;
  // Only the finder may ask, because it always asks everybody at once. Anyone asking one
  // place on their own could learn which place somebody is in.
  if (!fresh || !(await verify(`collect:${placeId}:${id}:${at}`, String(proof), FINDER.key))) return json({ error: "Replies are collected from every place at once, by the finder." }, 403);
  if (!(await isPublicKey(key))) return json({ error: "Not a card." }, 400);
  const [known, reply] = await Promise.all([inbox.keyOf(String(id)), guestList.replyTo(String(id))]);
  // A reply is only ever sealed to the key on the card itself.
  return json({ envelope: await seal(known ? reply : null, known || key) });
}

// ---- For the person inside ---------------------------------------------------------------

async function cardsFor(guest, inbox, guestList) {
  const [cards, answers] = await Promise.all([inbox.released(), guestList.answers()]);
  return cards.filter((card) => {
    const answer = answers[card.id];
    if (answer) return answer.slip === guest.slip && answer.state !== "hidden";
    return mayBe(guest, card);
  }).map((card) => {
    const state = answers[card.id]?.state || "new";
    const outside = { id: card.id, state, name: card.name, from: card.from, is: card.is, at: card.at };
    // The words inside stay closed until the guest says "that's me".
    return state === "new" ? outside : { ...outside, message: card.message, note: card.note, reply: answers[card.id].reply };
  });
}

const REPLIES = { safe: "I’m safe.", contact: "I’m safe. Here is how to reach me." };

async function guestDesk(path, request, inbox, guestList) {
  const sent = (await body(request)) || {};
  const guest = await guestList.guest(sent.slip);
  if (!guest) return json({ error: "We don't know that slip. Check the letters, or ask at the desk." }, 404);
  const me = { name: guest.name, language: guest.language, spot: guest.spot };
  if (path === "cards") return json({ me, cards: await cardsFor(guest, inbox, guestList) });

  const mine = (await cardsFor(guest, inbox, guestList)).find((card) => card.id === sent.id);
  if (!mine) return json({ error: "That card is not here." }, 404);
  const steps = { open: "open", notme: "hidden", later: "open", afraid: "afraid" };
  if (path === "answer") {
    const text = String(sent.text || "").replace(/\s+/g, " ").trim().slice(0, 280);
    const reach = String(sent.reach || "").replace(/\s+/g, " ").trim().slice(0, 120);
    if (!REPLIES[sent.kind]) return json({ error: "Choose what to say first." }, 400);
    if (sent.kind === "contact" && !reach) return json({ error: "Write how they can reach you." }, 400);
    if (mine.state === "new") return json({ error: "Open the card first." }, 400);
    const reply = { says: REPLIES[sent.kind], text, reach: sent.kind === "contact" ? reach : "", at: Date.now() };
    if (!(await guestList.answer(sent.id, guest.slip, "replied", reply))) return json({ error: "A reply was already sent." }, 409);
  } else if (steps[path]) {
    // "Not now" and "I'm afraid of this person" send nothing, and look like silence outside.
    if (!(await guestList.answer(sent.id, guest.slip, steps[path], null))) return json({ error: "A reply was already sent." }, 409);
  } else return json({ error: "Not found" }, 404);
  return json({ me, cards: await cardsFor(guest, inbox, guestList) });
}

/** The desk sees who may have a card waiting, never what it says or who sent it. */
async function staffDesk(request, inbox, guestList) {
  const sent = (await body(request)) || {};
  let slip = null;
  if (sent.name) {
    slip = await guestList.checkIn({
      name: String(sent.name).trim().slice(0, 80), age: Number.parseInt(sent.age, 10) || null,
      language: String(sent.language || "").slice(0, 40), spot: String(sent.spot || "").slice(0, 40),
    });
    if (!slip) return json({ error: "This rehearsal is full." }, 400);
  }
  const [guests, cards, answers] = await Promise.all([guestList.guests(), inbox.released(), guestList.answers()]);
  return json({
    slip,
    guests: guests.map((guest) => ({
      name: guest.name, age: guest.age, language: guest.language, spot: guest.spot,
      waiting: cards.some((card) => !answers[card.id] && mayBe(guest, card)),
      worried: Object.values(answers).some((row) => row.slip === guest.slip && row.state === "afraid"),
      rehearsalSlip: guest.slip,
    })),
  });
}

/**
 * Answer one request to this place.
 * `boxes` is { place, signingKey, inbox(world), guestList(world) }; each opens its own box.
 */
export async function placeApi(request, boxes) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: open });
  const world = scene(url.searchParams.get("scene"));
  if (request.method !== "POST" || !world) return json({ error: "Not found" }, 404, open);

  const path = url.pathname.replace(/^\/api\//, "");
  if (path === "cards") {
    const inbox = boxes.inbox(world);
    const who = await hash(`${boxes.who(request)}:${new Date().toISOString().slice(0, 10)}`);
    return takeCard(request, inbox, boxes.signingKey, boxes.place, who, world);
  }
  if (path === "held") return cardIsHeld(request, boxes.inbox(world), world);

  const [inbox, guestList] = [boxes.inbox(world), boxes.guestList(world)];
  if (path === "envelope") return giveEnvelope(request, inbox, guestList, boxes.place);
  if (path === "desk") return staffDesk(request, inbox, guestList);
  if (path.startsWith("guest/")) return guestDesk(path.slice(6), request, inbox, guestList);
  return json({ error: "Not found" }, 404, open);
}
