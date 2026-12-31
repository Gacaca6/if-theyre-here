// A colour just outside the normal range can come out pink on some Android phones:
// Chrome 124 wraps the missing blue round to a bright one when it paints a plain area.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

function linear(L, C, degrees) {
  const h = degrees * Math.PI / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}

test("every colour is one a plain screen can show", () => {
  let seen = 0;
  for (const file of readdirSync("web", { recursive: true }).filter((name) => /\.(css|html|js)$/.test(name) && !/generated|runtime/.test(name))) {
    for (const [text, L, percent, C, h] of readFileSync(`web/${file}`, "utf8").matchAll(/oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)[^)]*\)/g)) {
      seen += 1;
      for (const part of linear(percent ? L / 100 : +L, +C, +h)) assert.ok(part >= 0 && part <= 1, `${file} ${text}`);
    }
  }
  assert.ok(seen > 10);
});
