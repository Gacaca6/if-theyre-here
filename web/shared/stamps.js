// The four stamps, and the one postmark they all get.
const perforated = (() => {
  // Half-circle bites along each side of a 50 by 60 stamp.
  const side = (n, dx, dy) => Array.from({ length: n }, () => `h0 l${dx * 1.5} ${dy * 1.5} a2 2 0 0 0 ${dx * 4} ${dy * 4} l${dx * 1.5} ${dy * 1.5}`).join(" ");
  return `M4 3.5 ${side(6, 1, 0)} ${side(7.0, 0, 1)} ${side(6, -1, 0)} ${side(7, 0, -1)}z`;
})();

const ART = {
  // A schoolhouse, a bed by a window, a boat on the water, a closed door.
  school: ["oklch(0.72 0.12 62)", '<path d="M10 45V30l15-9 15 9v15zM25 21v-9h9v5h-9" fill="none" stroke="#fff" stroke-width="2.200" stroke-linejoin="round"/><path d="M22 45v-8h6v8M15.500 37v-3M34.500 37v-3" fill="none" stroke="#fff" stroke-width="2.200"/>'],
  hospital: ["oklch(0.74 0.09 172)", '<path d="M11 21v24M11 38h28v7M39 38v-3a5 5 0 0 0-5-5H18v8" fill="none" stroke="#fff" stroke-width="2.4"/><circle cx="15.500" cy="31.500" r="2.600" fill="#fff"/>'],
  ferry: ["oklch(0.42 0.08 235)", '<path d="M10 34h30l-5 8H15zM17 34v-7h13v7M22 27v-8h4v8" fill="#fff"/><path d="M8 47q4-3 8.500 0t8.500 0 8.500 0 8.500 0" fill="none" stroke="#fff" stroke-width="1.800"/>'],
  house: ["oklch(0.52 0.075 325)", '<path d="M16 48V17h18v31z" fill="none" stroke="#fff" stroke-width="2.200"/><circle cx="30" cy="33" r="1.700" fill="#fff"/>'],
};

const MARK = `<svg class="mark" viewBox="0 0 70 44" fill="none" stroke="currentColor" stroke-width="1.700" aria-hidden="true">
  <circle cx="21" cy="22" r="18"/><circle cx="21" cy="22" r="12.500"/>
  <path d="M41 11q4-3 8 0t8 0 8 0M42 18.500q4-3 8 0t8 0 8 0M42 26q4-3 8 0t8 0 8 0M41 33.500q4-3 8 0t8 0 8 0"/>
  <path d="M14.500 22.500l4.500 4.500 8.500-9.500" stroke-width="2.600"/></svg>`;

export function stamp(place) {
  const [colour, art] = ART[place.id];
  const item = document.createElement("li");
  item.className = "stamp";
  item.dataset.place = place.id;
  item.title = place.name;
  item.setAttribute("aria-label", place.name);
  item.innerHTML = `<svg viewBox="0 0 50 57" aria-hidden="true"><path d="${perforated}" fill="#fff" stroke="oklch(0.31 0.075 262 / 0.28)" stroke-width="0.700"/><rect x="7.500" y="7" width="35" height="42" fill="${colour}"/>${art}</svg>${MARK}`;
  return item;
}
