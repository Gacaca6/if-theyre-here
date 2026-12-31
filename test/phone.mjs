// A person's visit on a virtual phone, against the published sites, with real taps and typing:
//   DRIVER=http://127.0.0.1:9515 node test/phone.mjs android|iphone
// Chrome is driven by chromedriver and Safari by Appium. The script itself needs no packages.
import { mkdirSync, writeFileSync } from "node:fs";
import { request } from "node:http";

const phone = process.argv[2];
const DRIVER = process.env.DRIVER || "http://127.0.0.1:9515";
const FINDER = "https://if-theyre-here.vercel.app";
const SCHOOL = "https://halden-school-gym.vercel.app";
const ELEMENT = "element-6066-11e4-a52e-4f735466cecf";
const wants = {
  android: { browserName: "chrome", "goog:chromeOptions": { androidPackage: "com.android.chrome", androidDeviceSerial: "emulator-5554" }, "goog:loggingPrefs": { browser: "ALL" } },
  iphone: { browserName: "Safari", platformName: "iOS", "appium:automationName": "XCUITest", "appium:udid": process.env.UDID, "appium:platformVersion": process.env.IOS, "appium:usePreinstalledWDA": true, "appium:prebuiltWDAPath": process.env.WDA, "appium:wdaLaunchTimeout": 300_000, "appium:nativeWebTap": true },
}[phone];
mkdirSync("shots", { recursive: true });

let session = "";
// Plain http, because fetch gives up after five minutes and a virtual iPhone can need longer to start.
function drive(method, path, body) {
  return new Promise((done, fail) => {
    const ask = request(`${DRIVER}/session${session}${path}`, { method, headers: { "Content-Type": "application/json" }, timeout: session ? 90_000 : 600_000 }, (response) => {
      let text = "";
      response.setEncoding("utf8").on("data", (part) => { text += part; }).on("end", () => {
        const { value } = JSON.parse(text);
        if (response.statusCode === 200) done(value);
        else fail(new Error(`${value?.error}: ${value?.message?.split("\n")[0]}`));
      });
    });
    ask.on("error", fail).on("timeout", () => ask.destroy(new Error("The phone did not answer in time")));
    ask.end(body && JSON.stringify(body));
  });
}
const run = (script, ...args) => drive("POST", "/execute/sync", { script, args });
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(what, script, ...args) {
  for (let i = 0; i < 60; i += 1) {
    const found = await run(script, ...args).catch(() => null);
    if (found) return found;
    await pause(500);
  }
  throw new Error(`Never saw: ${what}`);
}
const shown = (css) => until(css, "const e = document.querySelector(arguments[0]); return e && e.getBoundingClientRect().height > 0 ? e : null", css);
const button = (text) => until(`the button ${text}`, "return [...document.querySelectorAll('button')].find((b) => b.textContent.includes(arguments[0]) && b.getBoundingClientRect().height > 0) || null", text);
const says = (text) => until(text, "return document.body.innerText.includes(arguments[0])", text);
const tap = async (element) => { await run("arguments[0].scrollIntoView({ block: 'center' })", element); await pause(500); await drive("POST", `/element/${element[ELEMENT]}/click`, {}); };
const type = async (css, text) => { const element = await shown(css); await tap(element); await drive("POST", `/element/${element[ELEMENT]}/value`, { text }); };
const go = (url) => drive("POST", "/url", { url });

const problems = [];
let n = 0;
async function look(what) {
  n += 1;
  await pause(900);
  writeFileSync(`shots/${phone}-${String(n).padStart(2, "0")}-${what}.png`, Buffer.from(await drive("GET", "/screenshot"), "base64"));
  const over = await run("return document.documentElement.scrollWidth - document.documentElement.clientWidth");
  if (over > 0) problems.push(`${what}: ${over}px wider than the screen`);
  console.log("seen", what);
}

try {
  let made;
  for (let i = 0; !made; i += 1) {
    made = await drive("POST", "", { capabilities: { alwaysMatch: wants } }).catch(async (error) => { console.log("not ready:", error.message); if (i === 2) throw error; await pause(10_000); return null; });
  }
  session = `/${made.sessionId}`;
  console.log(made.capabilities.browserName, made.capabilities.browserVersion);
  const scene = `phone-${phone}-${Date.now().toString(36)}`;

  await go(`${FINDER}/#scene=${scene}`);
  await shown("#ns-send");
  await run("return document.fonts.ready.then(() => true)");
  if (!(await run("return document.fonts.check('700 20px \"Familjen Grotesk\"')"))) problems.push("the font did not load");
  await look("finder");
  await type("#f-name", "Elena Markovic");
  await look("typing");
  await type("#f-age", "34");
  await type("#f-message", "We are all at Aunt Vera's. Mum is fine.");
  await type("#f-from", "Danilo");
  await type("#f-is", "brother");
  await run("document.activeElement.blur()");
  await run("document.getElementById('card').scrollIntoView({ block: 'center' })");
  await look("card");
  await tap(await shown("#send"));
  await shown("#under-sent");
  await says("If they are here, they will get your message");
  if ((await run("return document.querySelectorAll('.stamp.taken').length")) !== 4) problems.push("not all four took the card");
  await look("sent");

  await go(`${SCHOOL}/#scene=${scene}`);
  await type("#slip", "elna-34mk");
  await look("school");
  await tap(await button("Show my cards"));
  await says("The message is closed");
  await look("closed-card");
  await tap(await button("Yes, that’s me"));
  await says("We are all at Aunt Vera");
  await look("open-card");
  await tap(await button("Send “I’m safe”"));
  await says("You answered");
  await look("answered");

  await go(`${FINDER}/#scene=${scene}`);
  await until("the reply", "const b = document.getElementById('look'); if (b && b.getBoundingClientRect().height > 0 && !b.disabled) b.click(); return document.body.innerText.includes('They wrote back') || !!document.getElementById('back-says').textContent");
  await pause(1500);
  await run("document.getElementById('card').scrollIntoView({ block: 'center' })");
  await look("reply");
  for (const page of ["try.html", "both.html", "join.html"]) { await go(`${FINDER}/${page}`); await pause(2500); await look(page.replace(".html", "")); }
} catch (error) {
  problems.push(`STOPPED: ${error.message}`);
  await drive("GET", "/screenshot").then((png) => writeFileSync(`shots/${phone}-stopped.png`, Buffer.from(png, "base64"))).catch(() => {});
}
if (phone === "android") for (const line of await drive("POST", "/se/log", { type: "browser" }).catch(() => [])) if (line.level === "SEVERE") problems.push(line.message.slice(0, 200));
if (session) await drive("DELETE", "").catch(() => {});
console.log(problems.length ? `${problems.length} problems\n${problems.join("\n")}` : "no problems");
process.exit(problems.length ? 1 : 0);
