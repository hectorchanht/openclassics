---
created: 2026-12-29
title: Leftover files and code are not used
severity: low
source: .planning/audits/drift-2026-12-29.md (finding 10)
---

## Problem

- `site.webmanifest` and `favicon-32.png` are published (`_routes.json:11,15`) but nothing links them; both links were dropped in `97d107e`. The manifest colour `#0a0a0b` also differs from the page's `#0b0b10` (`index.html:20`).
- `cta_click` tracking (`index.html:400-401`) looks for `data-cta`, which no element has, so it never fires. The `.gold` style (`:33`) is unused.

## Solution

Restore the manifest and icon links and match the colour (the canon asks for a PWA). Add `data-cta` to the main buttons or remove the handler. Remove `.gold`.
