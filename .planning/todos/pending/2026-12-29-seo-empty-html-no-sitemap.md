---
created: 2026-12-29
title: Without JavaScript the page is almost empty, and it has no sitemap or structured data
severity: medium
source: .planning/audits/drift-2026-12-29.md (finding 5)
---

## Problem

- All `data-en` elements are empty in the HTML and filled by script (`index.html:85-120`, `:162`). The smoke check without a browser finds 179 characters and fails text, goal and roadmap.
- `/sitemap.xml` answers 404 on the live site, and `index.html` has no JSON-LD. The standing rule (Dawn canon, `memory/MEMORY.md:837`) asks for both.
- `/robots.txt` answers 200 with Cloudflare's content-signals text; this repo has no such file.

## Solution

Put the English text in the HTML and let the script replace it. Add `sitemap.xml` and JSON-LD, then run the dawn-publish `sync` so the new file is on the allowlist.
