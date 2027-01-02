---
created: 2026-12-29
title: The page still declares English after switching to Chinese
severity: medium
source: .planning/audits/drift-2026-12-29.md (finding 4)
---

## Problem

- `index.html:2` sets `lang="en"`; `apply()` (`:161-187`) never changes it. Screen readers can read the Chinese text with an English voice.
- Analytics reads its `lang` from the same attribute (`index.html:272`), so Chinese visits are recorded as `en`.
- Pinned as a todo test, `test/page.test.js:181`.

## Solution

In `apply()`, set `document.documentElement.lang` to `en` or `zh-Hant` (or `zh-HK`, as the copy is Cantonese). Then drop the `todo` flag. The first analytics events are sent after `apply()`, so they will be right too.

## Done

Fixed in `d1c1422` (2026-12-31). The test in `test/page.test.js` lost its `todo` mark on 2027-01-01 and now guards it.
