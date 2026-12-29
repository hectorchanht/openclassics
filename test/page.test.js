// OpenClassics page behaviour: runs the real inline scripts of index.html in a small fake
// browser (no dependency). Covers language, shelves, saint of the month, analytics consent.
// `todo` tests are known product bugs: they report without failing CI. Run: node --test test/
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const HOST = "https://openclassics.dawnstudio.app";

class El {
  constructor(tag, attrs = {}) { this.tag = tag; this.attrs = attrs; this.children = []; this.className = ""; this.textContent = ""; this.href = ""; this.parentNode = null; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  appendChild(c) { this.children.push(c); c.parentNode = this; return c; }
  set innerHTML(v) { assert.equal(v, "", "fake DOM only supports clearing"); this.children = []; }
  closest(sel) { assert.equal(sel, "a[href]"); for (let e = this; e; e = e.parentNode) if (e.tag === "a" && e.href) return e; return null; }
  find(tag) { return this.children.find((c) => c.tag === tag); }
}

function open({ search = "", store = {}, storageBlocked = false, dnt = null, now = "2026-12-15T12:00:00", edit = (s) => s } = {}) {
  const ids = {}, bilingual = [], handlers = {}, beacons = [], ticks = [];
  for (const m of html.replace(/<script[\s\S]*?<\/script>/g, "").matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/g)) {
    const attrs = Object.fromEntries([...m[2].matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
    const el = new El(m[1], attrs);
    if (attrs.id) ids[attrs.id] = el;
    if ("data-en" in attrs) bilingual.push(el);
  }
  const on = (type, fn) => (handlers[type] ||= []).push(fn);
  const blocked = () => { if (storageBlocked) throw new Error("storage blocked"); };
  const clock = { now: new Date(now).getTime() };
  const w = {
    location: { search, pathname: "/", href: HOST + "/" + search, host: new URL(HOST).host },
    localStorage: {
      getItem: (k) => { blocked(); return store[k] ?? null; },
      setItem: (k, v) => { blocked(); store[k] = String(v); },
      removeItem: (k) => { blocked(); delete store[k]; },
    },
    document: {
      documentElement: { lang: html.match(/<html lang="([^"]+)"/)[1] }, visibilityState: "visible",
      querySelectorAll: (s) => { assert.equal(s, "[data-en]"); return bilingual; },
      getElementById: (id) => ids[id] ?? null, createElement: (t) => new El(t), addEventListener: on,
    },
    navigator: { doNotTrack: dnt, sendBeacon: (url, blob) => { beacons.push({ url, body: JSON.parse(blob.text) }); return true; } },
    Blob: class { constructor(parts) { this.text = parts.join(""); } },
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [clock.now])); } static now() { return clock.now; } },
    setInterval: (fn) => ticks.push(fn), clearInterval: () => {},
    fetch: () => { throw new Error("unexpected fetch"); },
    crypto: { randomUUID: () => crypto.randomUUID() },
    URL, URLSearchParams, innerWidth: 320, addEventListener: on,
  };
  w.window = w;
  vm.createContext(w);
  for (const s of scripts) vm.runInContext(edit(s), w);
  return {
    w, ids, bilingual, store, beacons, clock,
    toggle: () => ids.langBtn.onclick(),
    fire: (type, ev = {}) => (handlers[type] || []).forEach((fn) => fn(ev)),
    sent: () => { w.DA.flush(); return beacons.flatMap((b) => b.body.batch); },
  };
}

test("first visit is English; the button flips every bilingual text to Chinese and back", () => {
  const p = open();
  assert.ok(p.bilingual.length > 20, "bilingual elements found");
  const shows = (lang) => p.bilingual.forEach((el) => {
    assert.ok(el.attrs["data-" + lang], `data-${lang} missing beside: ${el.attrs["data-en"]}`);
    assert.equal(el.textContent, el.attrs["data-" + lang]);
  });
  shows("en"); assert.equal(p.ids.langBtn.textContent, "繁中");
  p.toggle(); shows("zh"); assert.equal(p.ids.langBtn.textContent, "EN"); assert.equal(p.store["dawn-lang"], "zh");
  p.toggle(); shows("en"); assert.equal(p.store["dawn-lang"], "en");
});

test("language: ?lang wins over the saved choice and is saved; junk is ignored; blocked storage still works", () => {
  assert.equal(open({ store: { "dawn-lang": "zh" } }).w.L, "zh");
  const p = open({ search: "?lang=en", store: { "dawn-lang": "zh" } });
  assert.equal(p.w.L, "en"); assert.equal(p.store["dawn-lang"], "en");
  const junk = open({ search: "?lang=fr" });
  assert.equal(junk.w.L, "en"); assert.equal(junk.store["dawn-lang"], undefined);
  const b = open({ search: "?lang=zh", storageBlocked: true });
  assert.equal(b.w.L, "zh"); b.toggle(); assert.equal(b.w.L, "en");
});

test("shelves draw one card per entry, link to the right life in the current language, and never duplicate", () => {
  const p = open();
  const { LIVES, CLASSICS } = p.w;
  for (const lang of ["en", "zh"]) {
    if (lang === "zh") p.toggle();
    const url = (id) => `https://dawnbuddha.dawnstudio.app/?life=${id}&lang=${lang}`;
    const lives = p.ids.livesGrid.children, classics = p.ids.classicsGrid.children;
    assert.equal(lives.length, LIVES.length); assert.equal(classics.length, CLASSICS.length);
    LIVES.forEach((v, i) => { assert.equal(lives[i].find("h3").textContent, v[lang]); assert.equal(lives[i].find("a").href, url(v.id)); });
    CLASSICS.forEach((c, i) => {
      const a = classics[i].find("a");
      assert.equal(classics[i].find("h3").textContent, c[lang]);
      assert.equal(/\blocked\b/.test(classics[i].className), !c.life, c.en);
      if (!c.life) return assert.equal(a, undefined, `${c.en} has no life yet, so no link`);
      assert.equal(a.href, url(c.life));
      assert.ok(a.textContent.includes(LIVES.find((v) => v.id === c.life)[lang]), c.en);
    });
    assert.equal(p.ids.footDb.href, `https://dawnbuddha.dawnstudio.app/?lang=${lang}`);
  }
});

test("shelf data is complete in both languages and life ids are unique", () => {
  const { LIVES, CLASSICS } = open().w;
  assert.equal(new Set(LIVES.map((v) => v.id)).size, LIVES.length);
  const need = ["en", "zh", "enE", "zhE", "tagEn", "tagZh"];
  for (const v of LIVES) for (const k of ["id", ...need]) assert.ok(v[k], `${v.en}: ${k}`);
  for (const c of CLASSICS) for (const k of [...need, "qEn", "qZh"]) assert.ok(c[k], `${c.en}: ${k}`);
});

test("the ROADMAP text states the real number of lives in both languages", () => {
  const p = open(), n = p.w.LIVES.length;
  const road = p.bilingual.find((el) => /playable lives/.test(el.attrs["data-en"]));
  assert.ok(road.attrs["data-en"].includes(`${n} playable lives`) && road.attrs["data-zh"].includes(`${n} 個可玩生命`), `shelf has ${n} lives`);
});

test("saint of the month: same all month, next life each month, every life gets a turn across New Year", () => {
  const month = (now) => { const p = open({ now }); return { name: p.ids.monthName.textContent, href: p.ids.monthBtn.href }; };
  assert.deepEqual(month("2026-12-01T00:00:00"), month("2026-12-31T23:59:59"));
  const { LIVES } = open().w;
  const seq = LIVES.map((_, i) => month(new Date(2026, 8 + i, 15)));
  assert.equal(new Set(seq.map((m) => m.name)).size, LIVES.length);
  const at = (m) => LIVES.findIndex((v) => v.en === m.name);
  seq.forEach((m, i) => {
    assert.equal(m.href, `https://dawnbuddha.dawnstudio.app/?life=${LIVES[at(m)].id}&lang=en`);
    if (i) assert.equal(at(m), (at(seq[i - 1]) + 1) % LIVES.length);
  });
});

test("analytics: a visit sends session_start and pageview; a click off site sends only the host", () => {
  const p = open();
  const a = new El("a"); a.href = "https://dawnbuddha.dawnstudio.app/?life=buddha&lang=en";
  const inner = a.appendChild(new El("span"));
  p.fire("click", { target: inner });
  const home = new El("a"); home.href = HOST + "/";
  p.fire("click", { target: home });
  const ev = p.sent();
  assert.deepEqual(ev.map((e) => e.event), ["session_start", "pageview", "outbound"]);
  assert.equal(ev[2].properties.dest, "dawnbuddha.dawnstudio.app");
  assert.ok(ev.every((e) => e.properties.game === "openclassics" && e.properties.product_type === "site" && e.distinct_id === p.store["dawn-anon-id"]));
  assert.equal(p.beacons[0].url, "https://us.i.posthog.com/batch/");
});

test("analytics: Do Not Track or a saved opt-out sends nothing and stores no id", () => {
  for (const opts of [{ dnt: "1" }, { store: { "dawn-analytics-off": "1" } }]) {
    const p = open(opts);
    p.w.DA.track("x"); p.fire("pagehide");
    assert.deepEqual(p.sent(), []);
    assert.equal(p.store["dawn-anon-id"], undefined);
  }
});

test("analytics: opting out mid-visit deletes the id and stops all later events", () => {
  const p = open();
  p.w.DA.setOptOut(true);
  assert.equal(p.store["dawn-analytics-off"], "1"); assert.equal(p.store["dawn-anon-id"], undefined);
  const before = p.sent().length;
  p.w.DA.track("x"); p.fire("pagehide");
  assert.equal(p.sent().length, before);
});

test("analytics: a later visit keeps the same id and counts the days", () => {
  const first = open(), id = first.sent()[0].distinct_id;
  const again = open({ store: first.store, now: "2026-12-18T12:00:00" }).sent();
  assert.equal(again.find((e) => e.event === "return_visit").properties.days_since_last, 3);
  assert.equal(again[0].distinct_id, id);
});

test("analytics: blocked storage does not break the page", () => {
  const p = open({ storageBlocked: true });
  assert.ok(p.ids.livesGrid.children.length > 0);
  assert.equal(p.sent()[0].event, "session_start");
});

test("BUG: <html lang> follows the language toggle", { todo: "apply() never sets document.documentElement.lang" }, () => {
  const p = open(); p.toggle();
  assert.match(p.w.document.documentElement.lang, /^zh/);
});

test("BUG: adding a life does not swap this month's saint", { todo: "index is month % LIVES.length" }, () => {
  const add = (s) => s.replace("];\nvar CLASSICS=", ',{id:"new",en:"New",zh:"新",enE:"x",zhE:"x",tagEn:"x",tagZh:"x"}];\nvar CLASSICS=');
  const after = open({ edit: add });
  assert.equal(after.w.LIVES.length, open().w.LIVES.length + 1, "life added");
  assert.equal(after.ids.monthName.textContent, open().ids.monthName.textContent);
});

test("BUG: leaving the page sends session_end and the events still queued", { todo: "endSession() sets enabled=false before flush(), and flush() then returns early" }, () => {
  const p = open();
  p.clock.now += 120e3;
  p.fire("pagehide"); p.fire("pagehide");
  const ev = p.beacons.flatMap((b) => b.body.batch);
  assert.deepEqual(ev.map((e) => e.event), ["session_start", "pageview", "session_end"]);
  assert.equal(ev[2].properties.duration_bucket, "60-300");
});
