// Writes two real cards and lays the answers side by side.
import { PLACES } from "./core/ring.js";
import { makeCard, sendCard } from "./post.js";
import { mayBe } from "./core/names.js";

const $ = (id) => document.getElementById(id);
const el = (tag, ...children) => { const node = document.createElement(tag); node.append(...children); return node; };

$("ask").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.target.querySelector("button");
  const names = [event.target.a.value.trim(), event.target.b.value.trim()];
  button.disabled = true;
  button.textContent = "Writing to both…";
  try {
    const scene = `try-${crypto.randomUUID().slice(0, 12)}`;
    const write = async (name, where = scene) => {
      const { card, reason } = await makeCard({ name, from: "Danilo", is: "brother", message: "We are safe. Write back if you can." });
      if (!card) throw new Error(reason);
      return (await sendCard(card, where)).results;
    };
    // The first card of a visit is always slower, so one is sent for nothing. Then the two
    // go one after the other, in an order drawn by lot, and their times can be compared.
    await write("Nobody Atall", `${scene}-w`);
    const asked = [];
    for (const i of Math.random() < 0.5 ? [0, 1] : [1, 0]) asked[i] = await write(names[i]);
    [$("ha").textContent, $("hb").textContent] = names;
    $("rows").replaceChildren(...PLACES.map((place, i) => {
      const head = el("th", place.name);
      head.scope = "row";
      return el("tr", head, ...asked.map((results) => {
        const { data, text, ms, took } = results[i];
        if (!took) return el("td", data.error || "Could not be reached.");
        return el("td", `“${data.answer}”`, el("small", `${new TextEncoder().encode(text).length} bytes, ${ms} ms`));
      }));
    }));
    const all = asked.flat();
    const same = all.every((one) => one.took) && new Set(all.map((one) => one.data.answer)).size === 1 && new Set(all.map((one) => one.text.length)).size === 1;
    $("same").textContent = same ? "Eight answers. The same words, the same size." : "Not every place could be reached. Please try again.";
    $("told").textContent = "";
    $("result").hidden = false;
    // Only this page of the rehearsal knows, because the invented guests are in the public code.
    $("tell").onclick = () => {
      const here = names.filter((name) => ["Jelena Marković", "Elena Marković", "Yousef Haddad", "يوسف حداد", "Olufemi Adeyemi", "Aminata Diallo", "Tomás Reyes", "Nguyễn Thị Hoa", "Kartik Sharma", "Maria Santos"].some((guest) => mayBe({ name: guest }, { name })));
      $("told").textContent = here.length ? `${here.join(" and ")} ${here.length > 1 ? "are" : "is"} there. No place told you. We only know because we invented the guests.` : "Neither of them is there. No place told you. We only know because we invented the guests.";
    };
  } catch (error) { $("same").textContent = error instanceof TypeError ? "The places could not be reached. Please try again." : error.message; $("result").hidden = false; }
  finally { button.disabled = false; button.textContent = "Write to both again"; }
});
