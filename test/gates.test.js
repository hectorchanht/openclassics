// OpenClassics gates: a check that cannot go red protects nothing. Runs the real gate scripts offline
// against good and broken input. Run: node --test test/   (the smoke part needs python3)
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..");
function tmp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oc-gates-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("dawn-chrome gate: red when the shared component is unreachable, silent or unhappy; green only on its OK", (t) => {
  const run = (component, { status = 200, args = ["check"] } = {}) => {
    const dir = tmp(t); // also the script's TMPDIR, so leftovers show
    const stub = `globalThis.fetch = async () => new Response(${JSON.stringify(component)}, { status: ${status} });`;
    const r = spawnSync(process.execPath, ["--import", "data:text/javascript," + encodeURIComponent(stub), "scripts/dawn-chrome.mjs", ...args],
      { cwd: root, encoding: "utf8", env: { ...process.env, TMPDIR: dir, NODE_OPTIONS: "", NODE_V8_COVERAGE: "" } });
    assert.deepEqual(fs.readdirSync(dir).filter((f) => f.startsWith("dawn-chrome-")), [], "the fetched copy is removed");
    return r;
  };
  const ok = 'console.log("dawn-chrome: OK", JSON.stringify(process.argv.slice(2)))';
  const good = run(ok);
  assert.equal(good.status, 0, good.stderr);
  assert.deepEqual(JSON.parse(good.stdout.replace("dawn-chrome: OK ", "")), ["check", fs.realpathSync(root)]);
  assert.equal(run(ok, { args: [] }).status, 0, "check is the default command");
  const down = run(ok, { status: 503 });
  assert.equal(down.status, 1); assert.match(down.stderr, /cannot fetch .*HTTP 503/);
  const silent = run("");
  assert.equal(silent.status, 1); assert.match(silent.stderr, /component did not run/);
  assert.equal(run('console.log("dawn-chrome: OK"); process.exit(1)').status, 1, "drift");
  assert.notEqual(run("syntax error here").status, 0);
});

test("smoke gate: green on a sound page, red naming the check when text, language, share image or an asset breaks", (t) => {
  const page = `<html lang="en"><head><link rel="canonical" href="https://openclassics.dawnstudio.app/">
<meta property="og:image" content="https://openclassics.dawnstudio.app/og.png"><link rel="icon" href="/favicon.svg"></head>
<body><button>繁中</button><p data-en="x">${"A life, then its classic. ".repeat(40)}</p><h2>END GOAL</h2><h2>ROADMAP</h2></body></html>`;
  const run = (html, { og = "og.png" } = {}) => {
    const dir = tmp(t);
    fs.writeFileSync(path.join(dir, "index.html"), html);
    fs.copyFileSync(path.join(root, og), path.join(dir, "og.png"));
    fs.copyFileSync(path.join(root, "favicon.svg"), path.join(dir, "favicon.svg"));
    const r = spawnSync("python3", [path.join(root, ".smoke/check-site.py"), "--repo", dir, "--no-live", "--json"],
      { encoding: "utf8", env: { ...process.env, CHECK_SITE_CHROME: "none", PYTHONDONTWRITEBYTECODE: "1", PYTHONIOENCODING: "utf-8" } });
    assert.ifError(r.error);
    const { pass, targets } = JSON.parse(r.stdout);
    assert.equal(r.status, pass ? 0 : 1);
    return targets[0].checks.filter((c) => !c.pass).map((c) => c.check);
  };
  assert.deepEqual(run(page), []);
  assert.deepEqual(run(page.replace(/(A life, then its classic\. )+/, "short")), ["text"]);
  assert.deepEqual(run(page.replace("END GOAL", "")), ["goal"]);
  assert.deepEqual(run(page.replace("ROADMAP", "")), ["roadmap"]);
  assert.deepEqual(run(page.replace("繁中", "")), ["lang"]);
  assert.deepEqual(run(page, { og: "favicon-32.png" }), ["og"]);
  assert.deepEqual(run(page.replace("/favicon.svg", "/gone.svg")), ["assets"]);
});
