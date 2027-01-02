---
created: 2027-01-01
title: A visit turns a saved Simplified Chinese choice into Traditional
severity: low
source: .planning/audits/coverage-2027-01-01.md
---

## Problem

- Each Dawn app keeps `localStorage["dawn-lang"]` on its own origin, and links carry it to the next app. The shared `dawn-lang.js` stores `zh-Hans` for 简体.
- The first inline script of `index.html` accepts only `zh` and `en`, so with `zh-Hans` it starts in English. `dawn-lang.js` then presses `#langBtn`, whose handler writes `zh` over `zh-Hans`.
- Effect: arriving with `?lang=zh-Hans`, links carry `zh-Hans` on that visit. On the next visit without `?lang` they carry `zh`, so the reader lands in Traditional Chinese in other Dawn apps.
- Seen in headless Chrome: `?lang=zh-Hans`, then a later visit in the same profile. Pinned as a todo test in `test/page.test.js`.

## Solution

Start in `zh` when the saved or asked code is `zh-Hans`, without writing the key. Only a press by the reader should write it. Then drop the `todo` flag.
