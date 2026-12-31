// The sender's page: one card, written by hand or by the helper, and what happens to it.
import { ANSWER, PLACES } from "./core/ring.js";
import { MOST_WORDS, checkDraft, countWords } from "./core/card.js";
import { collect, makeCard, sendCard } from "./post.js";
import { stamp } from "./stamps.js";
import { keepAsking } from "./every.js";
import { startHelper } from "./start-helper.js";

const $ = (id) => document.getElementById(id);
const asked = new URLSearchParams(location.hash.slice(1));
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

/** The rehearsal this browser is in. "See both sides" and links to a card pass one along. */
const scene = asked.get("scene") || localStorage.getItem("scene") || `r-${crypto.randomUUID().slice(0, 13)}`;
if (!asked.get("scene")) localStorage.setItem("scene", scene);
const SAVED = `card:${scene}`;

const FIELDS = ["name", "age", "aka", "note", "message", "from", "is"];
const form = $("card");
const empty = () => ({ sent: null, reply: null });

export class Desk {
  constructor() {
    this.state = empty();
    $("stamps").append(...PLACES.map(stamp));
    $("words").firstElementChild.append(...Array.from({ length: MOST_WORDS }, () => document.createElement("li")));
    form.addEventListener("input", () => this.changed());
    form.addEventListener("submit", (event) => event.preventDefault());
    $("send").addEventListener("click", () => this.send());
    $("look").addEventListener("click", () => this.look(true));
    $("keep").addEventListener("click", () => this.copyLink());
    $("another").addEventListener("click", () => this.startAgain());
    this.restore();
  }

  draft() {
    const draft = Object.fromEntries(FIELDS.map((name) => [name, form.elements[name].value]));
    return { ...draft, aka: draft.aka.split(/[,;،]/).map((name) => name.trim()).filter(Boolean) };
  }

  changed() {
    const used = countWords(form.elements.message.value);
    [...$("words").firstElementChild.children].forEach((box, i) => box.classList.toggle("used", i < used));
    $("words").classList.toggle("over", used > MOST_WORDS);
    const left = MOST_WORDS - used;
    $("words").querySelector("output").textContent = left < 0 ? `${-left} too many` : `${left} ${left === 1 ? "word" : "words"} left`;
    form.querySelectorAll(".wrong").forEach((field) => field.classList.remove("wrong"));
    $("hint").textContent = "";
    for (const name of ["name", "message", "note", "aka", "from"]) form.elements[name].dir = "auto";
  }

  /** Write on the card for the visitor, a few letters at a time so they can see it happen. */
  async fill(given) {
    if (this.state.sent) return { ok: false, reason: "This card has been sent. Start another card first." };
    if ($("write").dataset.step === "write") {
      $("write").dataset.step = "filled";
      document.dispatchEvent(new CustomEvent("step"));
      if (matchMedia("(max-width: 860px)").matches) scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
    }
    const replaced = {};
    for (const name of FIELDS) {
      if (given[name] === undefined || given[name] === null) continue;
      const text = Array.isArray(given[name]) ? given[name].join(", ") : String(given[name]);
      const field = form.elements[name];
      if (field.value === text) continue;
      if (field.value && !text.includes(field.value)) replaced[name === "is" ? "visitor_is_their" : name] = field.value;
      const steps = calm || document.hidden ? 1 : Math.min(14, text.length);
      for (let i = 1; i <= steps; i += 1) {
        field.value = text.slice(0, Math.ceil((text.length * i) / steps));
        if (name === "message") this.changed();
        if (steps > 1) await wait(16);
      }
    }
    this.changed();
    // Shown to the helper, so that a detail it left out by mistake can go back on the card.
    return { ...this.view(), ...(Object.keys(replaced).length ? { youWroteOver: replaced, check: "If any of that was still right, write it back." } : {}) };
  }

  /** What the helper may know. A reply's words stay on the card: they never go to the model. */
  view() {
    const { is, ...draft } = this.draft();
    const { reason, field } = checkDraft({ ...draft, is });
    return {
      ok: true,
      stage: this.state.reply ? "a reply has come, and the visitor can read it on the card" : this.state.sent ? "sent, waiting" : "writing",
      card: { ...draft, visitor_is_their: is },
      wordsUsed: countWords(draft.message),
      wordsAllowed: MOST_WORDS,
      stillMissing: this.state.sent ? null : reason ? { field, reason } : null,
      // Only on paper so far: a model once told a visitor that an unsent message had arrived.
      delivered: this.state.sent ? "all four places have it" : "no, nothing has been sent to anyone",
      ...(draft.name && !draft.aka.length && !this.state.sent ? { doNow: "aka is empty. If this name has other likely spellings, write them there." } : {}),
      places: PLACES.map(({ name, kind }) => ({ name, kind })),
      answerEveryPlaceGives: this.state.sent ? ANSWER : null,
    };
  }

  /** Point at what is missing, or return null when the card is ready. */
  problem() {
    const { reason, field } = checkDraft(this.draft());
    return reason ? { reason, field } : null;
  }

  async send() {
    if (this.state.sent || this.busy) return { ok: false, reason: "This card was already sent." };
    const problem = this.problem();
    if (problem) {
      form.elements[problem.field].classList.add("wrong");
      form.elements[problem.field].focus();
      $("hint").textContent = problem.reason;
      return { ok: false, ...problem };
    }
    this.busy = true;
    $("send").disabled = true;
    $("hint").textContent = "Handing it over…";
    try {
      const { card, privateKey } = await makeCard(this.draft());
      const { results, holders, shown } = await sendCard(card, scene, (id, result) => {
        if (result.took) document.querySelector(`.stamp[data-place="${id}"]`).classList.add("taken");
      });
      if (!shown) {
        document.querySelectorAll(".stamp.taken").forEach((one) => one.classList.remove("taken"));
        const reason = results.find((one) => one.data.error)?.data.error
          || `Only ${holders} of the four places could be reached, and a card needs three. Check your connection and try again.`;
        $("hint").textContent = reason;
        return { ok: false, reason };
      }
      this.state = { sent: { card, privateKey, at: Date.now(), took: results.filter((r) => r.took).map((r) => r.place.id) }, reply: null };
      this.save();
      if (!calm) await wait(700);
      this.show();
      return { ok: true, answerFromEveryPlace: ANSWER, takenBy: holders };
    } finally {
      this.busy = false;
      $("send").disabled = false;
    }
  }

  show() {
    const { sent, reply } = this.state;
    $("write").dataset.step = reply ? "answered" : sent ? "sent" : "write";
    document.dispatchEvent(new CustomEvent("step"));
    for (const name of FIELDS) form.elements[name].readOnly = !!sent;
    $("under-write").hidden = !!sent;
    $("under-sent").hidden = !sent;
    form.classList.toggle("turned", !!reply);
    form.classList.remove("flat");
    // A turned face is drawn a little soft, so once it has turned it is laid flat.
    clearTimeout(this.lay);
    if (reply) this.lay = setTimeout(() => form.classList.add("flat"), 1200);
    $("card-state").textContent = sent ? `Given to ${sent.took.length} places, ${new Date(sent.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Not sent yet";
    this.stop?.();
    this.stop = null;
    if (!sent) { $("title").textContent = "Write to them once."; return; }

    document.querySelectorAll(".stamp").forEach((one) => one.classList.toggle("taken", sent.took.includes(one.dataset.place)));
    $("title").textContent = reply ? "They wrote back." : "It’s with all of them now.";
    $("lead").textContent = reply ? "Keep this link safe. It is the only key to this card." : "Keep this page open, or copy the link to come back to it.";
    $("answer").textContent = reply ? "" : `“${ANSWER}”`;
    $("took").replaceChildren(...(reply ? [] : sent.took.map((id) => {
      const row = document.createElement("li");
      row.append(Object.assign(document.createElement("span"), { textContent: PLACES.find((p) => p.id === id).name }), Object.assign(document.createElement("span"), { textContent: "Has your card" }));
      return row;
    })));
    $("wait-text").hidden = !!reply;
    $("look").hidden = !!reply;
    if (reply) {
      $("back-to").textContent = `To ${sent.card.from}`;
      $("back-says").textContent = reply.says;
      $("back-words").textContent = reply.text || "";
      $("back-reach").textContent = reply.reach || "";
    } else {
      this.stop = keepAsking(() => this.look(), 8000);
    }
  }

  async look(byHand = false) {
    const { sent, reply } = this.state;
    if (!sent || reply || this.looking) return;
    this.looking = true;
    if (byHand) $("wait-hint").textContent = "Asking all four…";
    try {
      const { replies } = await collect(sent.card, sent.privateKey, scene);
      if (byHand) $("wait-hint").textContent = replies.length ? "" : "Nothing yet. We keep looking while this page is open.";
      if (replies.length) {
        this.state.reply = replies[0];
        this.save();
        this.show();
      }
    } catch {
      if (byHand) $("wait-hint").textContent = "We could not reach the places. We will try again by ourselves.";
    } finally {
      this.looking = false;
    }
  }

  save() { try { localStorage.setItem(SAVED, JSON.stringify(this.state)); } catch { /* A private window may refuse. The link still works. */ } }

  restore() {
    try {
      if (asked.get("card")) this.state = { sent: JSON.parse(decodeURIComponent(escape(atob(asked.get("card"))))), reply: null };
      else this.state = JSON.parse(localStorage.getItem(SAVED)) || empty();
    } catch { this.state = empty(); }
    const card = this.state.sent?.card;
    if (card) for (const name of FIELDS) form.elements[name].value = Array.isArray(card[name]) ? card[name].join(", ") : card[name] ?? "";
    this.changed();
    this.show();
    if (card) this.look();
  }

  async copyLink() {
    // The key sits after the #, which browsers never send to a server.
    const link = `${location.origin}/#scene=${scene}&card=${encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(this.state.sent)))))}`;
    try {
      await navigator.clipboard.writeText(link);
      $("wait-hint").textContent = "Copied. Anyone with this link can read the reply, so keep it to yourself.";
    } catch { prompt("Copy this link. Anyone who has it can read the reply.", link); }
  }

  startAgain() {
    this.state = empty();
    localStorage.removeItem(SAVED);
    history.replaceState(null, "", asked.get("scene") ? `#scene=${scene}` : location.pathname);
    form.reset();
    document.querySelectorAll(".stamp.taken").forEach((one) => one.classList.remove("taken"));
    $("lead").textContent = "Every shelter and hospital will take your card. If they are there, they will read it, and they choose whether to answer.";
    this.changed();
    this.show();
    return this.view();
  }
}

export const desk = typeof document === "undefined" ? null : new Desk();
if (desk) startHelper((again) => import(`./helper.js${again}`));
