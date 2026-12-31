// What every site's helper shares: tidy the runtime's chat, and ask in plain words.
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
};

export function tidy({ greeting, placeholder }) {
  const first = document.querySelector("#ns-msgs .ns-msg.bot");
  if (first) first.textContent = greeting;
  const input = document.getElementById("ns-input");
  Object.assign(input, { dir: "auto", autocomplete: "off" });
  // The runtime changes the hint while it works and after each answer, so ours is put back.
  const hint = () => { const now = typeof placeholder === "function" ? placeholder() : placeholder; if (input.placeholder !== now) input.placeholder = now; };
  new MutationObserver(hint).observe(input, { attributeFilter: ["placeholder"] });
  hint();
  document.addEventListener("step", hint);
  // Lines fade out at the top of the log only when some have scrolled away.
  const lines = document.getElementById("ns-msgs");
  lines.addEventListener("scroll", () => lines.classList.toggle("scrolled", lines.scrollTop > 4), { passive: true });
  input.setAttribute("aria-label", "Message to the helper");
  input.dataset.agentCheck = "input";
  document.getElementById("ns-send").dataset.agentCheck = "send";
  document.getElementById("ns-key").dataset.agentCheck = "key";
  document.getElementById("ns-apply").dataset.agentCheck = "key-save";
  Object.assign(document.getElementById("ns-msgs"), { role: "log", tabIndex: 0, ariaLabel: "What you and the helper said" });
}

const log = () => document.getElementById("ns-msgs");
const toEnd = () => { log().scrollTop = log().scrollHeight; };

export const ask = {
  note(text) {
    log().append(el("div", { className: "ns-msg bot", textContent: text }));
    toEnd();
  },

  /** Ask in the chat whether another site may be asked something. */
  consent({ title, text, small, choices }) {
    return new Promise((resolve) => {
      const buttons = el("div", { className: "ns-consent-actions" });
      const box = el("div", { className: "ns-msg bot ns-consent" },
        el("div", { className: "ns-consent-title", textContent: title }),
        el("div", { className: "ns-consent-req", textContent: text.slice(0, 160) }),
        small && el("div", { className: "ns-consent-sub", textContent: small }), buttons);
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", title);
      for (const [answer, label] of choices) {
        const button = el("button", { type: "button", textContent: label, className: answer === "decline" ? "ghost" : "" });
        button.dataset.d = answer;
        button.addEventListener("click", () => {
          buttons.replaceWith(el("div", { className: "ns-consent-done", textContent: answer === "decline" ? "Not asked." : `You said: ${label}.` }));
          document.getElementById("ns-input").focus({ preventScroll: true });
          resolve(answer);
        }, { once: true });
        buttons.append(button);
      }
      log().append(box);
      toEnd();
      if (document.activeElement === document.body || document.activeElement?.closest("#agent-app")) buttons.firstChild.focus({ preventScroll: true });
    });
  },

  /** Ask before something that cannot be undone. */
  dialog({ title, text, quote, after, yes, no }) {
    return new Promise((resolve) => {
      const heading = el("h2", { textContent: title, tabIndex: -1, autofocus: true });
      const confirm = el("button", { type: "button", className: "main", textContent: yes });
      const decline = el("button", { type: "button", className: "quiet", textContent: no });
      const box = el("dialog", {}, el("div", { className: "sheet" }, heading, el("p", { textContent: text }),
        quote && el("blockquote", { textContent: quote, dir: "auto" }), after && el("p", { textContent: after }),
        el("div", { className: "choices" }, confirm, decline)));
      confirm.addEventListener("click", () => box.close("yes"));
      decline.addEventListener("click", () => box.close("no"));
      box.addEventListener("close", () => { box.remove(); resolve(box.returnValue === "yes"); });
      document.body.append(box);
      box.showModal();
    });
  },
};
