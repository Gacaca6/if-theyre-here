// A person's whole visit, in a real browser, with pictures: node test/walk.mjs <device>
// Needs the sites running, and playwright and axe-core, which the workflow installs.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import playwright from "playwright";

const { devices } = playwright;
const DEVICES = {
  desktop: ["chromium", { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }],
  laptop: ["firefox", { viewport: { width: 1280, height: 720 } }],
  tablet: ["webkit", devices["iPad Mini"]],
  iphone: ["webkit", devices["iPhone 15"]],
  small: ["webkit", { ...devices["iPhone SE"], viewport: { width: 320, height: 568 } }],
  android: ["chromium", devices["Pixel 7"]],
};
const name = process.argv[2] || "desktop";
const [engine, options] = DEVICES[name];
const [FINDER, SCHOOL, , , HOUSE] = (process.env.SITES || "http://localhost:4100,http://localhost:4101,http://localhost:4102,http://localhost:4103,http://localhost:4104").split(",");
const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
mkdirSync("shots", { recursive: true });

const browser = await playwright[engine].launch();
// The page's own rules forbid outside scripts, so the checker needs to step around them.
const context = await browser.newContext({ ...options, bypassCSP: true });
const problems = [];
const watch = (page) => {
  page.on("pageerror", (error) => problems.push(`${page.url()} ${error.message}`));
  // Two messages are not ours: Safari does not know one viewport word, and this Firefox
  // under Playwright complains about any page that frames another site.
  page.on("console", (line) => { if (line.type() === "error" && !/interactive-widget/.test(line.text()) && !(engine === "firefox" && /both\.html.*line: 0/s.test(line.text()))) problems.push(`${page.url()} ${line.text()}`); });
  return page;
};
let n = 0;
async function look(page, what) {
  n += 1;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `shots/${name}-${String(n).padStart(2, "0")}-${what}.png`, fullPage: true });
  const seen = await page.evaluate(() => {
    const inside = (node) => node.closest("p, li, details, .words") && node.tagName === "A";
    return {
      over: document.documentElement.scrollWidth - innerWidth,
      wide: [...document.querySelectorAll("body *")].filter((e) => e.checkVisibility() && e.getBoundingClientRect().right > innerWidth + 1).slice(0, 5).map((e) => e.outerHTML.slice(0, 60)).join(" "),
      small: [...document.querySelectorAll("button, input, textarea, summary")].filter((e) => e.checkVisibility() && !inside(e) && e.getBoundingClientRect().height < 24).map((e) => e.outerHTML.slice(0, 80)),
    };
  });
  if (seen.over > 0) problems.push(`${what}: ${seen.over}px wider than the screen ${seen.wide}`);
  seen.small.forEach((one) => problems.push(`${what}: hard to tap ${one}`));
  await page.evaluate(axe);
  const { violations } = await page.evaluate(() => axe.run({ resultTypes: ["violations"] }));
  for (const one of violations) problems.push(`${what}: ${one.impact} ${one.id} ${one.nodes.slice(0, 3).map((node) => `${node.target} ${node.any[0]?.message || ""}`).join(" | ")}`);
  console.log("seen", what);
}

try {
  const scene = `walk-${name}-${Date.now().toString(36)}`;
  const out = watch(await context.newPage());
  await out.goto(`${FINDER}/#scene=${scene}`);
  await out.locator("#ns-send").waitFor();
  await look(out, "finder");

  await out.getByRole("button", { name: "I’m looking for my sister" }).click();
  await out.waitForFunction(() => document.getElementById("f-is").value === "brother", null, { timeout: 20_000 });
  await look(out, "card-written");

  await out.locator("#ns-input").fill("yes please");
  await out.locator("#ns-send").click();
  await out.getByRole("button", { name: "Ask all four" }).click();
  await out.getByText("glasses, a scar or a ring").waitFor();
  await look(out, "asked-places");

  await out.locator("#ns-input").fill("it is ready, send it");
  await out.locator("#ns-send").click();
  const sheet = out.getByRole("dialog");
  await sheet.waitFor();
  await look(out, "confirm");
  await sheet.getByRole("button", { name: "Give it to all four" }).click();
  await out.getByText("with all of them now").waitFor();
  assert.equal(await out.locator(".stamp.taken").count(), 4);
  await look(out, "sent");

  const inside = watch(await context.newPage());
  await inside.goto(`${SCHOOL}/#scene=${scene}`);
  await inside.getByRole("button", { name: "Be Jelena Marković" }).waitFor();
  await look(inside, "school");
  await inside.locator("#slip").fill("elna-34mk");
  await inside.getByRole("button", { name: "Show my cards" }).click();
  await inside.getByText("The message is closed").waitFor();
  await look(inside, "closed-card");
  await inside.getByRole("button", { name: "Yes, that’s me" }).click();
  await inside.getByText("We are all at Aunt Vera").waitFor();
  await look(inside, "open-card");
  await inside.getByLabel("Your own words").fill("I have Nana's ring. My feet are cold but I'm fine.");
  await inside.getByLabel("How they can reach you").fill("I’ll ring Aunt Vera’s at six");
  await inside.getByRole("button", { name: "Send “I’m safe”" }).click();
  await inside.getByText("You answered").waitFor();
  await look(inside, "answered");

  await out.bringToFront();
  const more = out.getByRole("button", { name: "Look for a reply now" });
  if (await more.isVisible()) await more.click();
  await out.getByText("They wrote back").waitFor();
  await out.locator("#back").getByText("I have Nana's ring").waitFor();
  await look(out, "reply");

  for (const [address, what] of [[`${SCHOOL}/desk.html#scene=${scene}`, "desk"], [`${HOUSE}/#scene=${scene}`, "refuge"], [`${FINDER}/join.html`, "join"]]) {
    await inside.goto(address);
    await inside.waitForTimeout(800);
    await look(inside, what);
  }
  await inside.goto(`${FINDER}/try.html`);
  await inside.getByRole("button", { name: "Write to both" }).click();
  await inside.getByText("The same words, the same size").waitFor();
  await look(inside, "try");
  for (const story of ["there", "hiding"]) {
    await inside.goto("about:blank");
    await inside.goto(`${FINDER}/both.html#${story}`);
    await inside.waitForTimeout(2500);
    await look(inside, `both-${story}`);
  }
} catch (error) {
  problems.push(`STOPPED: ${error.message}`);
  for (const page of context.pages()) await page.screenshot({ path: `shots/${name}-stopped-${context.pages().indexOf(page)}.png` }).catch(() => {});
}
await browser.close();
console.log(problems.length ? `${name}: ${problems.length} problems\n${[...new Set(problems)].join("\n")}` : `${name}: no problems`);
process.exit(problems.length ? 1 : 0);
