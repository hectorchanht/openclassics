// OpenClassics shelf seam: every life card and every classic must deep-link to a
// life that exists in Dawn Buddha. Run: node --test test/   (LIVE=1 also checks the live site)
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { spawnSync } = require("node:child_process");
const { root, html, open } = require("./helpers.js");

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

// Needs python3 and Chrome: uses the smoke check's own renderer. Chrome missing = red, never a silent pass.
test("LIVE: a card's link opens that life in that language in Dawn Buddha", { skip: !process.env.LIVE }, () => {
  const render = (url) => {
    const py = 'import runpy,sys; m=runpy.run_path(".smoke/check-site.py"); sys.stdout.buffer.write((m["render"](sys.argv[1], m["find_chrome"]()) or "").encode())';
    return spawnSync("python3", ["-c", py, url], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }).stdout;
  };
  for (const [id, lang, htmlLang] of [["laozi", "en", "en"], ["huineng", "zh", "zh-Hant"]]) {
    const { w, ids } = open({ search: `?lang=${lang}` }), i = w.LIVES.findIndex((v) => v.id === id);
    const url = ids.livesGrid.children[i].find("a").href, dom = render(url);
    assert.ok(dom, `no page from Chrome for ${url}`);
    assert.equal(dom.match(/<html[^>]*\blang="([^"]+)"/)[1], htmlLang, url);
    const now = [...dom.matchAll(/<button\b[^>]*class="life now"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1].replace(/<[^>]+>/g, " "));
    assert.equal(now.length, 1, `${url}: one life is open`);
    assert.ok(now[0].includes(w.LIVES[i][lang]), `${url} opened: ${now[0].trim()}`);
  }
});
