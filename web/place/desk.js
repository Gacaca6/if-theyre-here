import { keepAsking } from "./every.js";
const asked = new URLSearchParams(location.hash.slice(1));
const scene = asked.get("scene") || sessionStorage.getItem("scene") || `r-${crypto.randomUUID().slice(0, 13)}`;
sessionStorage.setItem("scene", scene);
const $ = (id) => document.getElementById(id);
$("to-front").href = `./#scene=${scene}`;

async function show(guest = {}) {
  const response = await fetch(`/api/desk?scene=${scene}`, { method: "POST", body: JSON.stringify(guest) });
  const data = await response.json();
  if (!response.ok) { $("slip-out").textContent = data.error; return; }
  $("guests").replaceChildren(...data.guests.map((one) => {
    const row = document.createElement("tr");
    const cell = (text, bold) => { const td = document.createElement("td"); td.dir = "auto"; td.append(bold ? Object.assign(document.createElement("b"), { textContent: text }) : text); return td; };
    const status = one.worried ? cell("A card worried them. Please sit with them.", true) : cell(one.waiting ? "May have one waiting" : "None", one.waiting);
    row.append(cell(one.name + (one.age ? `, ${one.age}` : ""), true), cell(one.spot), cell(one.language), status);
    return row;
  }));
  if (data.slip) $("slip-out").textContent = `Their slip: ${data.slip}. Give it to them, and to nobody else.`;
}
$("check-in").addEventListener("submit", async (event) => {
  event.preventDefault();
  await show(Object.fromEntries(new FormData(event.target)));
  event.target.reset();
});
show();
keepAsking(() => show(), 15_000);
