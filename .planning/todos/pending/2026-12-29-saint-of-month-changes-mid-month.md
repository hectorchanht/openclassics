---
created: 2026-12-29
title: The Saint of the Month changes whenever a life is added
severity: medium
source: .planning/audits/drift-2026-12-29.md (finding 3)
---

## Problem

- `index.html:183` picks `month % LIVES.length`, so a longer list gives a different saint.
- December 2026 had three: Jesus with 9 lives (`4593a2f`), Huineng with 10 (`7c7e31b`, 12-20), Bodhidharma with 11 (`1f5456a`, 12-27). Computed from each commit's own list.
- The page promises one life a month (`index.html:88`, `:113`) while lives are added up to weekly, so this will recur. Pinned as a todo test, `test/page.test.js:186`.

## Solution

Make the pick independent of the list length, for example a dated month-to-life schedule with a fallback. Then drop the `todo` flag.
