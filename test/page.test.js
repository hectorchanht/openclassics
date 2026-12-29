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

function open({ search = "", store = {}, storageBlocked = false, dnt = null, now = "2026-12-15T12:00:00", edit = (s) => s, beacon = "ok", width = 320, uuid = true } = {}) {
  const ids = {}, bilingual = [], handlers = {}, beacons = [], posts = [], ticks = [];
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
    navigator: { doNotTrack: dnt, sendBeacon: beacon === "missing" ? undefined : (url, blob) => { if (beacon === "refused") return false; beacons.push({ url, body: JSON.parse(blob.text) }); return true; } },
    Blob: class { constructor(parts) { this.text = parts.join(""); } },
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [clock.now])); } static now() { return clock.now; } },
    setInterval: (fn) => ticks.push(fn), clearInterval: () => {},
    fetch: (url, init) => { if (beacon === "ok") throw new Error("unexpected fetch"); posts.push({ url, init, body: JSON.parse(init.body) }); return Promise.reject(new Error("offline")); },
    crypto: uuid ? { randomUUID: () => crypto.randomUUID() } : {},
    URL, URLSearchParams, innerWidth: width, addEventListener: on,
  };
  w.window = w;
  vm.createContext(w);
  for (const s of scripts) vm.runInContext(edit(s), w);
  return {
    w, ids, bilingual, store, beacons, posts, clock,
    tick: () => ticks.forEach((fn) => fn()),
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

test("every card and the month box show their full text in the current language", () => {
  const p = open();
  const { LIVES, CLASSICS } = p.w;
  for (const [lang, S, walk, begin] of [["en", "En", "Walk this life →", "Begin this month's life →"], ["zh", "Zh", "行呢個生命 →", "開始本月生命 →"]]) {
    if (lang === "zh") p.toggle();
    const text = (card, cls) => card.children.find((c) => c.className === cls)?.textContent;
    LIVES.forEach((v, i) => {
      const card = p.ids.livesGrid.children[i];
      assert.equal(text(card, "tag"), v["tag" + S]); assert.equal(text(card, "ess"), v[lang + "E"]); assert.equal(card.find("a").textContent, walk);
    });
    CLASSICS.forEach((c, i) => {
      const card = p.ids.classicsGrid.children[i];
      assert.equal(text(card, "tag"), c["tag" + S]); assert.equal(text(card, "ess"), c[lang + "E"]); assert.equal(text(card, "quote"), c["q" + S]);
    });
    const saint = LIVES.find((v) => v[lang] === p.ids.monthName.textContent);
    assert.equal(p.ids.monthLine.textContent, saint[lang + "E"]);
    assert.equal(p.ids.monthBtn.textContent, begin);
    assert.equal(p.ids.monthBtn.href, `https://dawnbuddha.dawnstudio.app/?life=${saint.id}&lang=${lang}`);
  }
});

test("analytics: when sendBeacon is missing or refuses, the same events go by fetch, and being offline is harmless", async () => {
  for (const beacon of ["missing", "refused"]) {
    const p = open({ beacon });
    p.w.DA.flush();
    assert.equal(p.posts.length, 1, beacon);
    const { url, init, body } = p.posts[0];
    assert.equal(url, "https://us.i.posthog.com/batch/");
    assert.equal(init.method, "POST"); assert.equal(init.keepalive, true);
    assert.deepEqual(body.batch.map((e) => e.event), ["session_start", "pageview"]);
  }
  await new Promise((r) => setImmediate(r)); // an unhandled rejection would fail this test
});

test("analytics: events go out at ten queued, on the timer and when the tab is hidden, each exactly once", () => {
  const p = open(), names = () => p.beacons.flatMap((b) => b.body.batch.map((e) => e.event)); // two queued at load
  for (let i = 1; i <= 7; i++) p.w.DA.track("e" + i);
  assert.equal(p.beacons.length, 0, "nine queued: not sent yet");
  p.w.DA.track("e8"); assert.equal(names().length, 10);
  p.w.DA.track("timer"); p.tick(); assert.equal(names().at(-1), "timer");
  p.w.DA.track("hidden"); p.fire("visibilitychange"); assert.equal(names().length, 11, "still visible: not sent");
  p.w.document.visibilityState = "hidden"; p.fire("visibilitychange"); assert.equal(names().at(-1), "hidden");
  const requests = p.beacons.length;
  p.tick(); assert.equal(p.beacons.length, requests, "an empty queue makes no request");
  assert.equal(new Set(names()).size, names().length, "no event sent twice");
});

test("analytics: an event carries only the documented fields, never the query string", () => {
  const p = open({ search: "?lang=en&email=someone@example.com" }), ev = p.sent();
  const common = ["$lib", "$lib_version", "game", "game_version", "is_returning", "lang", "platform", "product_type", "session_id"];
  for (const e of ev) {
    assert.deepEqual(Object.keys(e).sort(), ["distinct_id", "event", "properties", "timestamp"]);
    assert.deepEqual(Object.keys(e.properties).filter((k) => !common.includes(k)), e.event === "pageview" ? ["page"] : []);
  }
  assert.equal(ev.find((e) => e.event === "pageview").properties.page, "/");
  assert.ok(!JSON.stringify(p.beacons).includes("example.com"));
});

test("analytics: opting back in works from the next visit, under a new id", () => {
  const first = open(), id = first.store["dawn-anon-id"];
  first.w.DA.setOptOut(true);
  first.w.DA.setOptOut(false);
  assert.equal(first.store["dawn-analytics-off"], undefined);
  const next = open({ store: first.store }).sent();
  assert.equal(next[0].event, "session_start");
  assert.notEqual(next[0].distinct_id, id);
});

test("analytics: screen size classes, and a valid id in a browser without randomUUID", () => {
  for (const [width, want] of [[320, "mobile"], [640, "mobile"], [641, "tablet"], [1024, "tablet"], [1025, "desktop"]]) {
    assert.equal(open({ width }).sent()[0].properties.platform, want, String(width));
  }
  assert.match(open({ uuid: false }).store["dawn-anon-id"], /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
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
