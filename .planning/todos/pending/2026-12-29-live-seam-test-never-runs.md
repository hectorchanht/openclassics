---
created: 2026-12-29
title: The test that checks lives exist in Dawn Buddha never runs in CI
severity: low
source: .planning/audits/drift-2026-12-29.md (finding 8)
---

## Problem

- `test/shelf.test.js:31` is skipped unless `LIVE=1`, and no workflow sets it (`.github/workflows/test.yml:16`).
- Run by hand on 2026-12-29 it passes: all 11 ids exist. A renamed or removed life would go unnoticed.

## Solution

Set `LIVE=1` in a daily job, such as the existing `smoke.yml` schedule, rather than on every push.
