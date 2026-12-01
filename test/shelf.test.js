// OpenClassics shelf seam: every life card and every classic must deep-link to a
// life that exists in Dawn Buddha. Run: node --test test/   (LIVE=1 also checks the live site)
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
function shelf() {
  const src = html.match(/var LIVES=\[[\s\S]*?\];\s*var CLASSICS=\[[\s\S]*?\];/);
  assert.ok(src, "LIVES and CLASSICS arrays found");
  const ctx = {}; vm.createContext(ctx); vm.runInContext(src[0] + ";this.LIVES=LIVES;this.CLASSICS=CLASSICS;", ctx);
  return ctx;
}

test("every classic with a life points at a life card on this shelf", () => {
  const { LIVES, CLASSICS } = shelf();
  const ids = new Set(LIVES.map(l => l.id));
  for (const c of CLASSICS) if (c.life) assert.ok(ids.has(c.life), `${c.en} -> ${c.life}`);
});

test("the Sages series is on the shelf: Dawn Confucius unlocks the Analects, Dawn Jesus the parables", () => {
  const { LIVES, CLASSICS } = shelf();
  for (const id of ["confucius", "jesus"]) assert.ok(LIVES.find(l => l.id === id && /^Dawn /.test(l.en)), `${id} card branded`);
  assert.equal(CLASSICS.find(c => c.en === "The Analects").life, "confucius");
  assert.equal(CLASSICS.find(c => c.en === "The Parables").life, "jesus");
});

test("LIVE: every life id exists in the deployed Dawn Buddha", { skip: !process.env.LIVE }, async () => {
  const { LIVES } = shelf();
  const js = await (await fetch("https://dawnbuddha.dawnstudio.app/courses.js", { cache: "no-store" })).text();
  const w = {}; vm.runInNewContext(js, { window: w });
  const ids = new Set(["buddha", ...w.EXTRA_COURSES.map(c => c.id)]);
  for (const l of LIVES) assert.ok(ids.has(l.id), `${l.id} missing from live Dawn Buddha`);
});
