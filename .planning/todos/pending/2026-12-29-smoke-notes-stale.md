---
created: 2026-12-29
title: Smoke-check notes are out of date
severity: low
source: .planning/audits/drift-2026-12-29.md (finding 12)
---

## Problem

- `.smoke/RESULTS.md:3,12` records 5,828 characters on 2026-12-10; today's run gives 6,793. The verdict is still PASS.
- `.smoke/check-site.py:5-6` says a dot-folder is never shipped by the deploy. `252c00c` records that Pages uploaded every tracked file; the allowlist is what hides it now (live: 404).

## Solution

Reduce `RESULTS.md` to how to run the check, since CI holds the results. Correct the comment in dawn-test-kit and copy the script again; do not edit it here.
