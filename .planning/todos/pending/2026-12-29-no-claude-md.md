---
created: 2026-12-29
title: The repo has no CLAUDE.md, so its rules are scattered
severity: low
source: .planning/audits/drift-2026-12-29.md (finding 11)
---

## Problem

- No `CLAUDE.md`, `AGENTS.md` or `docs/`. The rules are in comments and another repo: do not edit the chrome regions by hand (`dawn-chrome.json:2`), the middleware (`functions/_middleware.js:4`) or the smoke script (`.smoke/check-site.py:5-7`); start from a fresh clone (dawnbuddha `EXPANSION-QUEUE.md` rule 0).
- Adding one life means editing `LIVES`, usually `CLASSICS`, the roadmap text in two languages and both READMEs. Nothing here lists those steps.

## Solution

Add a short `CLAUDE.md` with the generated files, the add-a-life steps, the check commands, and the fact that a push to `main` is the deploy.
