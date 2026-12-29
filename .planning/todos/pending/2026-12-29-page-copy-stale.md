---
created: 2026-12-29
title: Status and introduction text on the page is out of date
severity: low
source: .planning/audits/drift-2026-12-29.md (finding 9)
---

## Problem

- `index.html:119-120` says "STATUS · v1 2026-11-29"; both READMEs say v1.3, 2026-12-27.
- `index.html:92` says "you are the saint". The Shiva card says the player walks "beside the great yogi, never as him" (`index.html:147`), and Krishna and Muhammad are planned the same way.
- Tests cover the counts (`test/page.test.js:117`, `test/stale-copy.test.js:36`) but not the version.

## Solution

Update both, in English and Chinese, and extend the count test to compare the page's version with the READMEs.
