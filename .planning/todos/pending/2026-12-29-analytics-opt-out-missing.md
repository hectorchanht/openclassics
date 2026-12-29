---
created: 2026-12-29
title: Analytics promises an opt-out this site does not have
severity: high
source: .planning/audits/drift-2026-12-29.md (finding 1)
---

## Problem

- `index.html:191` says "opt-out in footer/settings" and `index.html:207` says a settings toggle must call `DA.setOptOut`. Nothing calls it: it is only defined (`:369`) and exported (`:386`). PostHog is live (`:213`).
- The footer's Privacy link (`index.html:128`) leads to an opt-out on dawnstudio.app. It saves the choice in that site's localStorage, which openclassics.dawnstudio.app cannot read, so it does not switch analytics off here.
- Only the browser's Do Not Track setting works (`index.html:249`).

## Solution

Add a visible opt-out on this site that calls `DA.setOptOut(true/false)` and shows its state. dawnbuddha has the same gap (its D1), so a fix in the shared chrome or shared module would cover both.
