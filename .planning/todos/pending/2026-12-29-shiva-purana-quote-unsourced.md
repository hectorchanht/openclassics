---
created: 2026-12-29
title: The Shiva Purana card shows a quotation with no source
severity: medium
source: .planning/audits/drift-2026-12-29.md (finding 7)
---

## Problem

- `index.html:158` puts "Shiva is the auspicious one — stillness that holds the world's poison so the world may live" in quotation marks, in the slot where other cards quote their text.
- No chapter or verse is given in the repo, and dawnbuddha `courses.js` does not contain it. It reads like a summary. **Not confirmed as invented**: the Purana itself was not searched.

## Solution

Find the verse and note it, or replace the line with a sourced quotation. If it is a summary, remove the quotation marks. Check the other cards' sources in the same pass.
