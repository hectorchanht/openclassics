// OpenClassics publish gate (functions/_middleware.js): repo-only files must answer 404,
// site files must pass through. Runs the real middleware source. Run: node --test test/
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

// Pages bundles the bare JSON imports; Node needs them inlined.
async function middleware(config = read("dawn-publish.json")) {
  const src = read("functions/_middleware.js")
    .replace(/^import routes from .*$/m, () => `const routes = ${read("_routes.json")};`)
    .replace(/^import config from .*$/m, () => `const config = ${config};`);
  assert.doesNotMatch(src, /^import /m, "an import this test does not inline was added");
  return import("data:text/javascript," + encodeURIComponent(src));
}

function call(mod, pathname, method = "GET") {
  const asked = [];
  const env = { ASSETS: { fetch: async (u) => { asked.push(u.pathname); return new Response("not-found page"); } } };
  const request = new Request("https://openclassics.dawnstudio.app" + pathname, { method });
  return mod.onRequest({ request, env, next: async () => new Response("passed") }).then((res) => ({ res, asked }));
}

test("repo-only paths answer 404 with the site's own not-found page", async () => {
  const mod = await middleware();
  const paths = ["/README.md", "/README.en.md", "/_routes.json", "/dawn-publish.json", "/functions/_middleware.js",
    "/scripts/dawn-chrome.mjs", "/test/shelf.test.js", "/.smoke/check-site.py", "/.github/workflows/test.yml", "/.git/config",
    "/og.png/../README.md", "/favicon.svg.bak", "/nope"];
  for (const p of paths) {
    const { res, asked } = await call(mod, p);
    assert.equal(res.status, 404, p);
    assert.equal(await res.text(), "not-found page", p);
    assert.deepEqual(asked, ["/404"], p);
    assert.equal(res.headers.get("cache-control"), "no-store", p);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff", p);
  }
});

test("a HEAD request for a hidden path is a 404 without a body", async () => {
  const { res } = await call(await middleware(), "/README.md", "HEAD");
  assert.equal(res.status, 404);
  assert.equal(res.body, null);
});

test("published paths and the spellings Pages redirects pass through", async () => {
  const mod = await middleware();
  for (const p of [...JSON.parse(read("_routes.json")).exclude, "/index.html", "/index", "/404.html", "/404/", "/?life=buddha&lang=zh"]) {
    const { res, asked } = await call(mod, p);
    assert.equal(await res.text(), "passed", p);
    assert.deepEqual(asked, [], p);
  }
});

test("a function route in dawn-publish.json passes, wildcard only under its prefix", async () => {
  const mod = await middleware('{"functions":["/api/*"]}');
  assert.equal((await call(mod, "/api/x")).res.status, 200);
  assert.equal((await call(mod, "/apiary")).res.status, 404);
});

test("every local file the page and manifest reference exists and is on the allowlist", async () => {
  const { isPublic } = await middleware();
  const refs = [...read("index.html").matchAll(/<(?:link|img|script|meta)\b[^>]*?\b(?:href|src|content)="((?:https:\/\/openclassics\.dawnstudio\.app)?\/[^"/][^"]*)"/g)]
    .map((m) => m[1].replace("https://openclassics.dawnstudio.app", ""));
  refs.push(...JSON.parse(read("site.webmanifest")).icons.map((i) => i.src));
  for (const known of ["/favicon.svg", "/og.png", "/apple-touch-icon.png"]) assert.ok(refs.includes(known), `scan missed ${known}`);
  for (const r of new Set(refs)) {
    assert.ok(fs.existsSync(path.join(root, r)), `${r} is not in the repo`);
    assert.ok(isPublic(r), `${r} is not published`);
  }
});
