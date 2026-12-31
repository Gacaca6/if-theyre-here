// Two people, two sites, one card.
import { PLACES } from "./core/ring.js";
import { STORIES } from "./stories.js";

const $ = (id) => document.getElementById(id);
const place = (id) => PLACES.find((one) => one.id === id);

function show(name) {
  const story = STORIES[name];
  const scene = `both-${crypto.randomUUID().slice(0, 12)}`;
  for (const tab of $("stories").children) tab.setAttribute("aria-selected", tab.dataset.story === name);
  $("story-text").textContent = story.text;
  $("out-name").textContent = story.out;
  $("in-name").textContent = story.in;
  $("which").children[0].textContent = story.out.split(",")[0];
  $("which").children[1].textContent = story.in.split(",")[0];
  // Only the part after # differs between stories, so the frames are made to load again.
  $("out").src = `./?embed=${scene}#scene=${scene}&story=${name}`;
  $("in").src = `${place(story.place).url}/${story.page || ""}?embed=${scene}#scene=${scene}${story.slip ? `&slip=${story.slip}` : ""}`;
}

function side(which) {
  $("frames").dataset.side = which;
  for (const button of $("which").children) button.setAttribute("aria-pressed", button.dataset.side === which);
}

$("stories").addEventListener("click", (event) => { if (event.target.dataset.story) { side("out"); show(event.target.dataset.story); } });
$("which").addEventListener("click", (event) => { if (event.target.dataset.side) side(event.target.dataset.side); });
show(STORIES[location.hash.slice(1)] ? location.hash.slice(1) : "there");
