---
created: 2026-12-29
title: CI cannot stop a bad deploy
severity: medium
source: .planning/audits/drift-2026-12-29.md (finding 6)
---

## Problem

- Cloudflare Pages deploys every push to `main`; the checks start after the same push (`.github/workflows/test.yml:4`, `dawn-chrome.yml:4`).
- It happened: `1f5456a` was live with dawn-chrome red (run 52136155355, 2026-12-27 16:15 UTC) until `f90cf3c` at 17:03 UTC. Both the red state and the repair are in the run list.
- The new stale-copy test (`test/stale-copy.test.js`) reports the known pitfall but does not prevent it. dawnbuddha has the same finding (its D5).

## Solution

Push expansion runs to a branch and fast-forward `main` only when all workflows are green, or protect `main` with required checks. Fix it together with dawnbuddha, whose `EXPANSION-QUEUE.md` drives both repos.
