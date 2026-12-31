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
    // Both cards leave at the same moment, so they meet the same connection. The first pair of a
    // visit is always slower, so it is sent for nothing. Then three pairs, and the middle time counts.
    const pair = async (n) => {
      const two = [], where = n ? `${scene}-${n}` : scene;
      const order = Math.random() < 0.5 ? [0, 1] : [1, 0];
      await Promise.all(order.map(async (i) => { two[i] = await write(names[i], where); }));
      return two;
    };
    await pair("w");
    const pairs = [await pair(0), await pair(1), await pair(2)];
    const rounds = [0, 1].map((i) => pairs.map((two) => two[i]));
    const middle = (list) => list.toSorted((x, y) => x - y)[1];
    const asked = rounds.map((three) => three[0].map((one, at) => ({ ...one, took: three.every((r) => r[at].took), ms: middle(three.map((r) => r[at].ms)), same: three.every((r) => r[at].text?.length === one.text?.length) })));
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
    const same = all.every((one) => one.took && one.same) && new Set(all.map((one) => one.data.answer)).size === 1 && new Set(all.map((one) => one.text.length)).size === 1;
    $("same").textContent = same ? "Eight answers. The same words, the same size." : "One of the places is busy. Wait a minute, then try again.";
    $("told").textContent = "";
    $("result").hidden = false;
    // Only this page of the rehearsal knows, because the invented guests are in the public code.
    $("tell").onclick = () => {
      const here = names.filter((name) => ["Jelena Marković", "Elena Marković", "Yousef Haddad", "يوسف حداد", "Olufemi Adeyemi", "Aminata Diallo", "Tomás Reyes", "Nguyễn Thị Hoa", "Kartik Sharma", "Maria Santos"].some((guest) => mayBe({ name: guest }, { name })));
      $("told").textContent = here.length ? `${here.join(" and ")} ${here.length > 1 ? "are" : "is"} there. No place told you. We only know because we invented the guests.` : "Neither of them is there. No place told you. We only know because we invented the guests.";
    };
  } catch (error) { $("same").textContent = error instanceof TypeError ? "The places could not be reached. Wait a minute, then try again." : error.message; $("result").hidden = false; }
  finally { button.disabled = false; button.textContent = "Write to both again"; }
});
