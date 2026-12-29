// OpenClassics static pages: search and share metadata, and the not-found page. Run: node --test test/
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const HOME = `https://${JSON.parse(read("dawn-publish.json")).host}/`;
const pngSize = (f) => {
  const b = fs.readFileSync(path.join(root, f));
  assert.equal(b.toString("latin1", 1, 4), "PNG", f);
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};

test("home page: title, description, canonical and share card are present and agree", () => {
  const head = read("index.html").split("</head>")[0];
  const meta = (k) => {
    const all = [...head.matchAll(new RegExp(`<meta (?:name|property)="${k}" content="([^"]*)">`, "g"))];
    assert.equal(all.length, 1, `exactly one ${k}`);
    assert.ok(all[0][1].trim(), `${k} is empty`);
    return all[0][1];
  };
  const title = head.match(/<title>([^<]+)<\/title>/)[1];
  assert.match(title, /OpenClassics/);
  assert.equal(meta("og:title"), title); assert.equal(meta("twitter:title"), title);
  for (const k of ["description", "og:description", "twitter:description", "og:image:alt"]) meta(k);
  assert.deepEqual([...head.matchAll(/<link rel="canonical" href="([^"]*)">/g)].map((m) => m[1]), [HOME]);
  assert.equal(meta("og:url"), HOME);
  assert.equal(meta("og:image"), HOME + "og.png"); assert.equal(meta("twitter:image"), HOME + "og.png");
  assert.equal(meta("twitter:card"), "summary_large_image");
  assert.equal(`${meta("og:image:width")}x${meta("og:image:height")}`, pngSize("og.png"));
  assert.match(meta("viewport"), /width=device-width/);
  assert.doesNotMatch(head, /noindex/);
});

test("manifest icons have the size they declare", () => {
  for (const i of JSON.parse(read("site.webmanifest")).icons) assert.equal(pngSize(i.src.slice(1)), i.sizes, i.src);
});

test("not-found page: hidden from search, and readable in both languages with a way home without scripts", () => {
  const page = read("404.html"), bare = page.replace(/<script[\s\S]*?<\/script>/g, "");
  assert.match(page, /<meta name="robots" content="noindex">/);
  assert.match(bare, /<a href="\/">[^<]*Back to OpenClassics[^<]*返回/);
  assert.match(bare, /not here[^<]*找不到/);
  assert.match(page, /data-product="openclassics"/);
});
