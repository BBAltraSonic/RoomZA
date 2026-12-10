---
name: piko-mascot-decisions
description: "Settled choices for Piko, the meerkat mascot/voice of the Pinpoint assistant (language, lister tone, final art)"
metadata:
  type: project
---

Piko (meerkat in a green Pinpoint hoodie) becomes the name, face and voice of the Pinpoint assistant. Kit (art + React components) is `piko-kit/` on branch `wip/piko-kit` (pushed 2026-12-10 from the old PC, where it was untracked; run `npm install` in its `demo/`); character bible + rollout at `docs/piko-character-bible.md` in that branch.

Settled by the user 2026-11-24:
- **Plain, natural English — no slang** ("howzit", "lekker" etc. rejected).
- **Piko is on the lister/business side too, but more professional** there (brief, no jokes).
- **The art in piko-kit is final** — no redraws or animation rig; design around its small sprite sizes (≈half pixel height max in CSS px), CSS-only motion.

Phase 1 built 2026-11-24 on local branch `feat/piko-phase1` (worktree .claude/worktrees/piko-phase1, based on unmerged feat/assistant-chat-window), uncommitted: art in public/piko (WebP only), src/features/piko (art.ts, lines.ts, piko.tsx), Piko in chat/dock/lister panel/empty states; bible moved into that branch. Uses the app font/colours, not the kit's Nunito/tokens.

Phase 2 decided 2026-11-24 (bible section 10): panel = chat with component + text answers; Ask Piko = field + preset filter chips; answers only from in-app data; results in chat AND map/list; proactive: new matches, welcome back, tips while browsing, no-results rescue — build all four.

Pre-existing failures, not Piko's: architecture conformance flags src/components/navigation/dock-assistant.ts; map-view-loader theme test flakes under full-suite load.

**Why:** user wants Piko to be a recognisable character, not just a chat icon, while keeping the assistant's fixed-sentence design (AI never writes Piko's lines).
**How to apply:** build on [[pinpoint-ai-assistant-decisions]]; Piko lines are keyed fixed sentences with a mood each. Don't propose slang, hero-size art or a Rive rig.
