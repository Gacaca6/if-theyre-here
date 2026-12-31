// A guest's own page: open a card, read it, and decide.
import { keepAsking } from "./every.js";
import { startHelper } from "./start-helper.js";
import { FACTS } from "./facts.js";
import { MOST_WORDS, countWords } from "./core/card.js";

const $ = (id) => document.getElementById(id);
const asked = new URLSearchParams(location.hash.slice(1));
const scene = asked.get("scene") || sessionStorage.getItem("scene") || `r-${crypto.randomUUID().slice(0, 13)}`;
sessionStorage.setItem("scene", scene);
$("to-desk").href = `desk.html#scene=${scene}`;

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.flat().filter(Boolean));
  return node;
};

for (const [title, text] of [["Open", FACTS.open], ["We speak", FACTS.languages], ["Cards", FACTS.passesCards], ["What helps us", FACTS.helpsUs], ["Our rule", FACTS.rule], ["Giving", FACTS.bring]]) {
  $("facts").append(el("div", {}, el("dt", { textContent: title }), el("dd", { textContent: text })));
}

async function call(path, body) {
  const response = await fetch(`/api/guest/${path}?scene=${scene}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

export class Guest {
  constructor() {
    this.slip = "";
    this.cards = [];
    this.drafts = new Map();
    $("slip-form").addEventListener("submit", (event) => { event.preventDefault(); this.arrive($("slip").value); });
    $("leave").addEventListener("click", () => this.leave());
    this.offerSlips();
    const slip = asked.get("slip") || sessionStorage.getItem("slip");
    if (slip) this.arrive(slip);
    keepAsking(() => this.slip && this.refresh(), 8000);
  }

  /** The rehearsal hands out its slips. A real place prints one for each guest. */
  async offerSlips() {
    const response = await fetch(`/api/desk?scene=${scene}`, { method: "POST", body: "{}" });
    for (const guest of (await response.json()).guests.slice(0, 5)) {
      const button = el("button", { type: "button", textContent: `Be ${guest.name}`, dir: "auto" });
      button.addEventListener("click", () => this.arrive(guest.rehearsalSlip));
      $("slips").append(button);
    }
  }

  async arrive(slip) {
    try {
      const { me, cards } = await call("cards", { slip });
      this.slip = slip;
      this.me = me;
      sessionStorage.setItem("slip", slip);
      this.take(cards);
      document.dispatchEvent(new CustomEvent("guest", { detail: me }));
    } catch (error) {
      sessionStorage.removeItem("slip");
      $("slip-hint").textContent = error.message;
    }
  }

  leave() {
    Object.assign(this, { slip: "", me: null, cards: [], shown: "" });
    sessionStorage.removeItem("slip");
    $("slip").value = "";
    $("arrive").hidden = false;
    $("cards").hidden = true;
    document.dispatchEvent(new CustomEvent("guest", { detail: null }));
  }

  async refresh() {
    try { this.take((await call("cards", { slip: this.slip })).cards); } catch { /* The next look will try again. */ }
  }

  async step(path, id, more = {}) {
    try { this.take((await call(path, { slip: this.slip, id, ...more })).cards, true); return { ok: true }; }
    catch (error) { return { ok: false, reason: error.message }; }
  }

  take(cards, always = false) {
    const now = JSON.stringify(cards);
    // Never redraw under somebody who is writing.
    if (now === this.shown && !always) return;
    this.shown = now;
    this.cards = cards;
    document.dispatchEvent(new CustomEvent("cards"));
    $("arrive").hidden = true;
    $("cards").hidden = false;
    $("whose").textContent = `${this.me.name}, ${this.me.spot}`;
    $("pile").replaceChildren(...(cards.length ? cards.map((card) => this.letter(card)) : [
      el("p", { className: "nothing", textContent: "No card for you right now. Leave this open, or come back to it. New cards appear by themselves." }),
    ]));
  }

  letter(card) {
    const open = card.state !== "new";
    const face = el("div", { className: "face front" },
      el("p", { className: "card-kind", textContent: "Family message" }),
      el("p", { className: "to", dir: "auto" }, `For ${card.name}`),
      el("p", { className: "who", dir: "auto", textContent: card.from }),
      card.is && el("p", { className: "to", textContent: `They say they are your ${card.is}.` }),
      open ? el("p", { className: "words-in", dir: "auto", textContent: card.message }) : el("div", { className: "sealed", textContent: "The message is closed." }));
    return el("article", { className: "letter" }, el("div", { className: "card" }, face), this.choices(card));
  }

  choices(card) {
    const hint = el("p", { className: "hint", role: "status" });
    const act = (label, className, go) => {
      const button = el("button", { type: "button", className, textContent: label });
      button.addEventListener("click", async () => {
        const { ok, reason } = await go();
        if (!ok) hint.textContent = reason;
      });
      return button;
    };
    const box = (...children) => el("div", { className: "reply" }, children, hint);

    if (card.state === "new") return box(
      el("h2", { textContent: "Is this you?" }),
      el("p", { textContent: "Your name is close to the one on this card. They are not told that you are here, or that you are reading this." }),
      el("div", { className: "acts" },
        act("Yes, that’s me", "main", () => this.step("open", card.id)),
        act("No, someone else", "quiet", () => this.step("notme", card.id))));
    if (card.state === "afraid") return box(el("p", { className: "done", textContent: "Nothing was sent. The desk has been told that a card worried you, without a name or what it says. Someone will come and sit with you." }));
    if (card.state === "replied") return box(el("p", { className: "done" }, `You answered: “${card.reply.says}${card.reply.text ? ` ${card.reply.text}` : ""}” They are not told which place it came from.`));

    const draft = this.drafts.get(card.id) || {};
    const words = el("textarea", { rows: 2, id: `w-${card.id}`, maxLength: 280, value: draft.text || "", dir: "auto" });
    const reach = el("input", { type: "text", id: `r-${card.id}`, maxLength: 120, value: draft.reach || "", dir: "auto" });
    reach.setAttribute("aria-describedby", `b-${card.id}`);
    const keep = () => this.drafts.set(card.id, { text: words.value, reach: reach.value });
    words.addEventListener("input", keep);
    reach.addEventListener("input", keep);
    const send = (kind) => async () => {
      if (countWords(words.value) > MOST_WORDS) return { ok: false, reason: `A card holds ${MOST_WORDS} words.` };
      return this.reply(card.id, kind, words.value, reach.value);
    };
    return box(
      el("h2", { textContent: "Do you want to answer?" }),
      el("p", { textContent: "You don’t have to. If you do, they learn that you are alive and in one of four places, but not which one. If you don’t, they see nothing at all." }),
      el("label", { htmlFor: words.id, textContent: "Your own words, if you like" }), words,
      el("label", { htmlFor: reach.id, textContent: "How they can reach you, only if you want that" }), reach,
      el("p", { className: "beware", id: `b-${card.id}`, textContent: "Naming this place, or your spot in it, tells them where you are. A phone number or somebody you both know does not." }),
      el("div", { className: "acts" }, act("Send “I’m safe”", "main", () => send(reach.value.trim() ? "contact" : "safe")())),
      el("div", { className: "acts small" },
        act("Not now", "quiet", async () => { await this.step("later", card.id); return { ok: false, reason: "That’s fine. The card stays here for you." }; }),
        act("I’m afraid of this person", "quiet", () => this.step("afraid", card.id))));
  }

  reply(id, kind, text = "", reach = "") { return this.step("answer", id, { kind, text, reach }); }

  /** The one card the helper may talk about: open, and not answered yet. */
  current() { return this.cards.find((card) => card.state === "open") || null; }

  draftFor(id, text, reach) {
    this.drafts.set(id, { text, reach });
    this.take(this.cards, true);
  }
}

export const guest = new Guest();
if (!$("agent-app")) throw new Error("No helper on this page.");
startHelper((again) => import(`./helper.js${again}`));
