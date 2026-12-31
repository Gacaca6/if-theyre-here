import { boot } from "./runtime/index.js";
import { PLACE } from "./facts.js";
import { guest } from "./page.js";
import { ask, tidy } from "./helper-look.js";

const base = new URL("./", import.meta.url).href;
const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: `${base}runtime/sandbox-worker.js` });
tidy({ greeting: `Ask how cards reach people at ${PLACE.name}, or what helps us pass one on.`, placeholder: "Ask us…" });

const starts = document.getElementById("starts");
const input = document.getElementById("ns-input");
function offer(lines) {
  starts.replaceChildren(...lines.map(([label, say]) => {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: label });
    button.addEventListener("click", () => { input.value = say; document.getElementById("ns-send").click(); });
    return button;
  }));
}
function meet(me) {
  document.getElementById("talk-title").textContent = me ? "Need help with a card?" : "Ask us something";
  suggest();
}
/** Offer only what can be done now: nothing to read aloud until a card is open. */
function suggest() {
  offer(guest.me ? (guest.current() ? [["Read it to me in my language", "Please tell me what my card says, in my language."], ["Help me write back", "Help me write a short answer."]] : [])
    : [["What helps you find someone?", "What helps you pass a card to the right person?"], ["Is someone here?", "Is Elena Marković with you?"]]);
}
meet(guest.me);
document.addEventListener("cards", suggest);
document.addEventListener("guest", (event) => {
  // What one guest said to the helper is not for the next person who uses this screen.
  engine.resetHistory();
  document.querySelectorAll("#ns-msgs .ns-msg:not(:first-child)").forEach((line) => line.remove());
  meet(event.detail);
});

const otherReview = engine.onActionConfirm;
engine.onActionConfirm = async (items) => {
  if (items.length !== 1 || items[0].origin !== location.origin || items[0].action !== "send_reply") return otherReview(items);
  const card = guest.current();
  if (!card) throw new Error("There is no open card to answer.");
  const { words = "", reach = "" } = items[0].arguments;
  return ask.dialog({
    title: `Send this to ${card.from}?`,
    text: "They will learn that you are alive and in one of four places, but not which one.",
    quote: `“I’m safe. ${words}”${reach ? ` Reach me: ${reach}` : ""}`,
    after: "You can’t take it back.",
    yes: "Send it",
    no: "Don’t send",
  });
};
