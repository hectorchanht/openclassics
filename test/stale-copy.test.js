// OpenClassics stale-copy seam. Run: node --test test/
// 1f5456a (auto-expansion, 2026-12-27) was built from an old workspace copy and put an
// older dawn-chrome back into index.html; its sister push ba5909f in dawnbuddha also put
// English back into README.md. Chrome drift itself: `node scripts/dawn-chrome.mjs check`.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const html = read("index.html");
const zh = read("README.md");
const en = read("README.en.md");

test("index.html keeps the current shared chrome, not the pre-2026-12-21 one", () => {
  for (const r of ["style", "header", "footer"]) {
    assert.ok(html.includes(`<!--dawn-chrome:${r}-->`) && html.includes(`<!--/dawn-chrome:${r}-->`), `missing dawn-chrome ${r} region`);
  }
  assert.ok(html.includes("--logo-max:"), "old dawn-chrome copy: run node scripts/dawn-chrome.mjs sync");
});

test("README.md is Traditional Chinese, README.en.md is English, each links the other", () => {
  const share = (s) => {
    const text = s.replace(/\(https?:[^)]*\)|https?:\S+|`[^`]*`/g, "");
    const han = (text.match(/\p{Script=Han}/gu) || []).length;
    return han / (han + (text.match(/[A-Za-z]+/g) || []).length);
  };
  assert.ok(share(zh) > 0.6, `README.md Han share ${share(zh).toFixed(2)}: the Chinese README was overwritten`);
  assert.ok(share(en) < 0.4, `README.en.md Han share ${share(en).toFixed(2)}: expected English`);
  for (const [name, s] of [["README.md", zh], ["README.en.md", en]]) {
    assert.ok(s.includes("(README.md)") && s.includes("(README.en.md)"), `${name} lost the language links`);
  }
});

test("both READMEs state the number of lives and classics on the shelf", () => {
  const count = (from, to, key) => html.slice(html.indexOf(from), html.indexOf(to, html.indexOf(from))).split(key).length - 1;
  const lives = count("var LIVES=[", "];", "{id:");
  const classics = count("var CLASSICS=[", "];", "{life:");
  assert.ok(zh.includes(`${lives} 個人生`) && zh.includes(`${classics} 部經典`), `README.md: shelf has ${lives} lives, ${classics} classics`);
  assert.ok(en.includes(`${lives} Lives`) && en.includes(`${classics} Classics`), `README.en.md: shelf has ${lives} lives, ${classics} classics`);
});
