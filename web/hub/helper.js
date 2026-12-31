// Starts the helper in the page and puts its questions in this site's own words.
import { boot } from "./runtime/index.js";
import { PLACES } from "./core/ring.js";
import { words } from "./core/names.js";
import { desk } from "./page.js";
import { ask, tidy } from "./helper-look.js";
import { STORIES } from "./stories.js";

const base = new URL("./", import.meta.url).href;
const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: `${base}runtime/sandbox-worker.js` });
tidy({
  greeting: "Tell me who you’re looking for, in your own words and any language. I’ll write it on the card.",
  placeholder: () => ({ write: "I’m looking for…", filled: "Tell me what to change…" })[document.getElementById("write").dataset.step] || "Ask me something…",
});

const input = document.getElementById("ns-input");
const story = STORIES[new URLSearchParams(location.hash.slice(1)).get("story")];
if (story) {
  const button = Object.assign(document.createElement("button"), { type: "button", textContent: story.button });
  button.dataset.say = story.say;
  document.getElementById("starts").replaceChildren(button);
}
document.getElementById("starts").addEventListener("click", (event) => {
  const text = event.target.dataset?.say;
  if (!text) return;
  input.value = text;
  document.getElementById("ns-send").click();
  document.getElementById("starts").hidden = true;
});

// ---- Asking the places ------------------------------------------------------------------

/** Nobody's name may leave this page inside a question. The helper is told not to; this makes sure. */
export function namesIn(text, draft) {
  const secret = new Set([draft.name, draft.from, ...draft.aka].flatMap(words).filter((word) => word.length > 2));
  return words(text).filter((word) => secret.has(word));
}

let allowedThisTime = false;
const run = engine.runTurn.bind(engine);
engine.runTurn = (...args) => { allowedThisTime = false; return run(...args); };

engine.onConsent = async (info) => {
  const place = PLACES.find((one) => new URL(one.url).host === info.peerOrigin);
  if (place && namesIn(info.requestText || "", desk.draft()).length) {
    ask.note(`Stopped a question to ${place.name}, because it had a name in it.`);
    return "decline";
  }
  if (place && allowedThisTime) return "allow";
  const answer = await ask.consent({
    title: `Ask ${place?.name || info.peerLabel}?`,
    text: `“${info.requestText || ""}”`,
    small: "They are only asked this. They are not told who you are looking for.",
    choices: [["always", "Ask all four"], ["allow", "Only this one"], ["decline", "Don’t ask"]],
  });
  // "Ask all four" lasts for this one message, not for ever.
  if (answer === "always") { allowedThisTime = true; return "allow"; }
  return answer;
};

// ---- Sending the card --------------------------------------------------------------------

const otherReview = engine.onActionConfirm;
engine.onActionConfirm = async (items) => {
  if (items.length !== 1 || items[0].origin !== location.origin || items[0].action !== "send_card") return otherReview(items);
  const problem = desk.problem();
  if (problem) throw new Error(problem.reason);
  const draft = desk.draft();
  return ask.dialog({
    title: "Give this card to all four places?",
    text: `${PLACES.map((place) => place.name).join(", ")} will each get the whole card, with your name on it.`,
    quote: `To ${draft.name}: “${draft.message}” ${draft.from}`,
    after: "Only somebody the card fits will be shown it. You can’t take it back.",
    yes: "Give it to all four",
    no: "Not yet",
  });
};
