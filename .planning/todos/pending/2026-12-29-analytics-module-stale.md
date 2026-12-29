---
created: 2026-12-29
title: The copied analytics module is old and never sends session_end
severity: medium
source: .planning/audits/drift-2026-12-29.md (finding 2)
---

## Problem

- `index.html:193-390` is a copy of dawn-analytics `browser/dawn-analytics.js`. It is v1.1.0 (`:277`); the shared one is v1.5.0. `check-inline.mjs index.html` exits 1: "stale or edited copy".
- `index.html:356` disables sending before `:361` flushes, so `flush()` returns early (`:307`), so `session_end` is never sent and events still queued can be lost. Upstream fixed this in v1.2.0. Pinned here as a todo test, `test/page.test.js:193`.
- No workflow checks the copy, although its header says "SINGLE SOURCE".

## Solution

Reuse the shared module: run `node <dawn-analytics>/scripts/check-inline.mjs --write index.html`, then review the diff. Its write mode has an open bug (dawn-analytics todo `drift-2026-12-22-check-inline-write-aborts`). Drop the `todo` flag at `test/page.test.js:193` and update its expected property: v1.5.0 sends `duration_s`, not `duration_bucket`. Add the check to CI.
