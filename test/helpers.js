// Shared by the test files: repo reads, PNG size, the publish middleware, and a small fake browser
// that runs the real inline scripts of index.html (no dependency). Holds no tests.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const pngSize = (f) => {
  const b = fs.readFileSync(path.join(root, f));
  assert.equal(b.toString("latin1", 1, 4), "PNG", f);
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};

// Pages bundles the bare JSON imports; Node needs them inlined.
async function middleware(config = read("dawn-publish.json")) {
  const src = read("functions/_middleware.js")
    .replace(/^import routes from .*$/m, () => `const routes = ${read("_routes.json")};`)
    .replace(/^import config from .*$/m, () => `const config = ${config};`);
  assert.doesNotMatch(src, /^import /m, "an import this test does not inline was added");
  return import("data:text/javascript," + encodeURIComponent(src));
}

const html = read("index.html");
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

module.exports = { root, read, pngSize, middleware, html, HOST, El, open };
