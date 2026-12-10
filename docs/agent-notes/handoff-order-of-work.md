---
name: handoff-order-of-work
description: Session handoffs must tell the next agent to finish deferred and open items before starting the next phase
metadata:
  type: feedback
---

Every session handoff must say, in its "Pick up here", that the next agent clears the deferred and open items first and only then starts the next phase. List those items as an ordered to-do, and name the next phase separately (phase number, task numbers) so it isn't mixed in with the deferred items.

Stricter since the second correction (also 2026-11-27): the handoff must not leave anything "deferred". Every leftover item becomes a gate the next agent must close (done and verified, or answered by the user) before any phase work starts. That includes pre-existing bugs found along the way, such as a lint error, and items waiting on the user, where the agent asks and waits rather than skipping. An item that truly cannot be closed yet, such as one waiting on a flag rollout, must state its unblock condition and the exact point at which it gets done, and the next-phase work must not depend on it.

**Why:** On 2026-11-27 the user corrected a swipe-feed handoff whose "Pick up here" offered "merge the PR or start phase 1c". It skipped the leftover items, which would otherwise pile up phase after phase.

**How to apply:** When the session-handoff skill runs, split "Deferred + open" into items to finish first (marking which need the user's decision or go-ahead, such as deploys, merges and DB migrations) and a separate "Next phase" line. Make "Pick up here" state the order: finish those items first, then the named next phase. Related: [[pstack-workflow]].
