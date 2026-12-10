---
name: swipe-feed-specials-decisions
description: "User's answers for swipe feed phase 1d (specials) — heart/X meaning and a separate preview step; still to be written into the .kiro spec"
metadata:
  type: project
---

Answered by the user on 2026-11-27 (gate G7), before phase 1d was started:

- **♥ / ✕ on a special mean the same as on homes.** ♥ saves to the saved specials; ✕ passes for this session only. Expired specials drop out of the queue. The action bar shows Book / Visit / Directions / Contact.
- **Specials get their own preview step.** They must not ride `SWIPE_FEED` straight to users even once homes are `on`: specials show in the feed only with `?feed=1` until the user has checked them, then a separate switch turns them on.
- The user chose to **keep strict gate order** (G4 → G8 before phase 1d), even when offered to start 1d early.

**Why:** the user decided these when asked; the spec (`.kiro/specs/swipe-feed/requirements.md`, `design.md`) has no specials design yet.
**How to apply:** at G7, write both answers into requirements.md and design.md before any 1d code. See [[handoff-order-of-work]].
