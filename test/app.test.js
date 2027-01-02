// OpenClassics as an installable, offline, two-theme app: theme switch, offline list, manifest, and the
// wiring of the shared Dawn scripts. Run: node --test test/   (LIVE=1 also checks the shared scripts)
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { root, read, pngSize, middleware, html, HOST } = require("./helpers.js");

const head = html.split("</head>")[0];
const COLORS = { dark: "#0b0b10", light: "#f6f1e6" };

/** Runs the real theme script of <head> and returns what the visitor sees. */
function theme({ saved, blocked = false } = {}) {
  const src = head.match(/<script data-dawn-theme="[^"]*">([\s\S]*?)<\/script>/)[1];
  const store = saved === undefined ? {} : { "dawn-theme": saved }, clicks = [];
  const el = () => { const a = {}; return { a, style: {}, getAttribute: (k) => a[k] ?? null, setAttribute: (k, v) => { a[k] = v; } }; };
  const doc = el(), meta = el();
  const localStorage = {
    getItem: (k) => { if (blocked) throw new Error("storage blocked"); return store[k] ?? null; },
    setItem: (k, v) => { if (blocked) throw new Error("storage blocked"); store[k] = v; },
  };
  const document = { documentElement: doc, querySelector: (s) => (s === 'meta[name="theme-color"]' ? meta : null),
    addEventListener: (type, fn) => { assert.equal(type, "click"); clicks.push(fn); } };
  const w = { document, localStorage }; w.window = w;
  vm.runInNewContext(src, w);
  const click = (on) => clicks.forEach((fn) => fn({ target: { closest: (s) => (on && s === "[data-theme-toggle]" ? {} : null) } }));
  return { store, click, shown: () => [doc.a["data-theme"], doc.style.colorScheme, meta.a.content] };
}
const look = (t) => [t, t, COLORS[t]];

test("theme: dark at first, the saved one before first paint, and junk falls back to dark", () => {
  assert.deepEqual(theme().shown(), look("dark"));
  assert.deepEqual(theme({ saved: "light" }).shown(), look("light"));
  assert.deepEqual(theme({ saved: "sepia" }).shown(), look("dark"));
  assert.ok(head.indexOf("<script data-dawn-theme") < head.indexOf("<style"), "set before the styles, so no flash");
});

test("theme: the header button switches page and browser colour and saves; other clicks do nothing", () => {
  assert.match(html, /<button\b[^>]*\bdata-theme-toggle\b[^>]*\baria-label="[^"]+"/);
  const p = theme();
  p.click(false); assert.deepEqual(p.shown(), look("dark"));
  p.click(true); assert.deepEqual(p.shown(), look("light")); assert.equal(p.store["dawn-theme"], "light");
  p.click(true); assert.deepEqual(p.shown(), look("dark")); assert.equal(p.store["dawn-theme"], "dark");
});

test("theme: blocked storage still lets the visitor switch", () => {
  const p = theme({ blocked: true });
  p.click(true); assert.deepEqual(p.shown(), look("light"));
});

test("theme: both themes define the same colours, and text stays readable (WCAG AA, 4.5)", () => {
  const vars = (sel) => Object.fromEntries([...head.slice(head.indexOf(sel + "{--bg")).split("}")[0].matchAll(/--([\w-]+):(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
  const themes = { dark: vars(":root"), light: vars('[data-theme="light"]') };
  assert.deepEqual(Object.keys(themes.light).sort(), Object.keys(themes.dark).sort());
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  for (const [name, v] of Object.entries(themes)) {
    assert.equal(v.bg, COLORS[name], "the browser bar matches the page");
    for (const text of ["text", "text2", "muted", "ink-gold"]) for (const back of ["bg", "panel", "fill"]) {
      const [hi, lo] = [lum(v[text]), lum(v[back])].sort((a, b) => b - a), ratio = (hi + 0.05) / (lo + 0.05);
      assert.ok(ratio >= 4.5, `${name}: ${text} on ${back} is ${ratio.toFixed(2)}`);
    }
  }
});

/** Runs the real sw.js and returns the saved list, as the shared worker finds it, and the imported scripts. */
function offline() {
  const imported = [], w = {}; w.self = w;
  w.importScripts = (u) => imported.push({ u, list: w.DAWN_OFFLINE && [...w.DAWN_OFFLINE] });
  vm.runInNewContext(read("sw.js"), w);
  return { imported, list: [...w.DAWN_OFFLINE] };
}
const external = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);

test("offline: the list is ready before the shared worker loads, and holds the page with all it needs", () => {
  const { imported, list } = offline();
  assert.deepEqual(imported, [{ u: "https://dawnstudio.app/lib/dawn-offline/v1/dawn-offline-sw.js", list }]);
  assert.equal(new Set(list).size, list.length, "no duplicates");
  const links = [...head.matchAll(/<link rel="(?:icon|manifest|apple-touch-icon)" href="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(links.length, 3);
  for (const need of ["/", ...links, ...JSON.parse(read("site.webmanifest")).icons.map((i) => i.src), ...external]) assert.ok(list.includes(need), `${need} is not saved`);
});

test("offline: every saved local path exists and is published; one 404 would stop the whole install", async () => {
  const { isPublic } = await middleware();
  for (const p of ["/sw.js", ...offline().list.filter((u) => u.startsWith("/"))]) {
    assert.ok(fs.existsSync(path.join(root, p === "/" ? "index.html" : p)), `${p} is not in the repo`);
    assert.ok(isPublic(p), `${p} is not published`);
  }
});

test("shared scripts: language runs in <head> before the page's own script and can press its button; offline is deferred", () => {
  const tag = (name) => html.match(new RegExp(`<script\\b[^>]*/${name}\\.js"[^>]*>`))[0];
  const lang = tag("dawn-lang");
  assert.ok(head.includes(lang)); assert.doesNotMatch(lang, /\b(?:defer|async)\b/);
  assert.match(lang, /data-langs="en,zh"/);
  const button = lang.match(/data-click="#([^"]+)"/)[1];
  assert.match(html, new RegExp(`<button\\b[^>]*\\bid="${button}"`));
  assert.match(tag("dawn-offline"), /\bdefer\b/);
});

test("manifest: installable, opens the home page in its own window, in the page's colours", () => {
  const m = JSON.parse(read("site.webmanifest"));
  assert.ok(m.name && m.short_name);
  assert.deepEqual([m.id, m.start_url, m.scope, m.display], ["/", "/", "/", "standalone"]);
  assert.deepEqual([m.theme_color, m.background_color], [COLORS.dark, COLORS.dark]);
  const plain = m.icons.filter((i) => !i.purpose || /\bany\b/.test(i.purpose)).map((i) => i.sizes);
  for (const s of ["192x192", "512x512"]) assert.ok(plain.includes(s), `${s} icon`);
  assert.ok(m.icons.some((i) => /\bmaskable\b/.test(i.purpose)), "maskable icon");
  assert.equal(pngSize("apple-touch-icon.png"), "180x180");
});

test("LIVE: every shared script answers as JavaScript that this site may save", { skip: !process.env.LIVE }, async () => {
  const { imported, list } = offline();
  for (const u of new Set([...external, ...list.filter((x) => /^https:/.test(x)), ...imported.map((i) => i.u)])) {
    const res = await fetch(u, { cache: "no-store", headers: { origin: HOST } });
    assert.equal(res.status, 200, u);
    assert.match(res.headers.get("content-type"), /javascript/, u);
    assert.ok(["*", HOST].includes(res.headers.get("access-control-allow-origin")), `${u}: no CORS, so it cannot be saved`);
  }
});
