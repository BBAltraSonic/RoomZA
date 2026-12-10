---
name: pinpoint-ai-assistant-decisions
description: "Settled product decisions for the Pinpoint AI assistant (customer + lister sides); customer mode done, business mode server layer and UI still to build"
metadata:
  type: project
---

Status 2026-11-24 (all uncommitted on branch docs/pinpoint-ai-assistant-proposal): customer mode finished (memory sync, save-and-alert, compare, listing facts, relax, section quick filters, test sets). Business mode: pure models, DB tables `assistant_reminders` + `assistant_action_log` (migration 20261124120200), and the server layer (business-data/-view/-actions/-api in src/features/assistant/business/, POST /api/assistant/business, `changeListingPrice` in listings/actions) done. Approve rebuilds the preview server-side and runs only items found there. Panel UI built 2026-11-24 (business-panel/-templates/-assistant-button, button with badge on /post/listings). Also done 2026-11-24: eval runner has search/lister/writing jobs; new listing prefills /dashboard/listings/new via sessionStorage handoff and adds description+features after draft creation; "improve_listing" template applies a better description on Approve; voice input (browser speech) in all three panels; draft privacy/AI policy versions in migration 20261124120300 (drafts only, need counsel review + admin publish; NOT applied to dev DB). "Renew an expiring special" not built: no existing action to call. The approvals log never records reminders (that would leak them to the organisation).

Settled by the user:
- One assistant, two modes: customer mode on map/search pages, lister (business) mode on the dashboard. Adapts to what the lister actually has (rooms, services, specials), not a declared business type.
- Lives in a side panel (desktop) / bottom sheet (phone). Most interaction happens inside it.
- Answers through UI, not text, using custom-built Pinpoint templates. **A2UI dropped for v1** (2026-11-23): the AI only picks a template and fills its fields; Pinpoint validates and renders. Components take IDs and load facts from the DB; only approve-type buttons execute, and they run Pinpoint server code.
- **No reply drafting** — the AI never writes messages to customers. User was firm on this.
- Lister side keeps the user's full original five capabilities (conversation intelligence, potential customer management, listing creation assistant, business intelligence, task execution with approval) plus "What needs my attention today?". User pushed back when I over-simplified — don't cut scope, keep simplicity in the build.
- Customer side first. AI output = the discovery search URL (filters already live in the URL; map pins and results follow it). Fixed quick filters per section (not AI-chosen). English only. Must have memory across visits. Guests get a small daily AI-search allowance, signed-in users more.

- Business side: Today screen + five capabilities as A2UI screens; actions only via change preview + Approve (decisions about a person approved one at a time).
- Business side settled 2026-11-23: **no business memory** (no stored lister preferences for ranking); reminders show **in the side panel only**, not as notifications; the panel **updates on its own** in the background; AI cost: free open models (NVIDIA / Hugging Face-type) through OpenRouter; components are custom-built templates and AI is used only where really necessary; org members **see the whole organisation's** listings and people.

- 2026-11-24: reminders are **private to the member who set them** (other org members can't see them). User **will buy the one-off $10 OpenRouter credit** (≈1,000 free-model requests/day). Proposal lives at `docs/pinpoint-ai-assistant-proposal.md`. User picked `nvidia/nemotron-3.5-super-vl:free`; its free endpoint is NVIDIA trial terms (logs prompts, not for production), so build/test on free with made-up data; user decided (2026-11-24) to **run production on the free version too**; paid version of the same model (~$10/month) is only the fallback if NVIDIA withdraws it or the trial terms bite.

- 2026-11-24: **AI never sees user-sensitive data and does no summaries.** No chat summaries, no AI reading messages. AI only gets the text the person just typed (with contact details stripped, lister's people's names handled locally) or a listing's public fields. AI jobs cut from six to four.

- 2026-11-24 **chat design** (user approved, in proposal "Chat design"): panel becomes a conversation thread (messages, cards, tap-able suggested replies, day/time chip pickers), modelled on Redfin "Ask Redfin" / Tidio. Pinpoint writes every assistant line as fixed per-template sentences; AI still only picks templates. "Talk to a person" = message the landlord/seller/provider via existing flows, not Pinpoint support. Opens from the dock button plus an *Ask* button on every listing, special and service. Thread lasts for the visit only (session storage); memory keeps chips. Build order in proposal. Step 1 (chat window) committed 2026-11-24 as f431226 on local branch `feat/assistant-chat-window` (not pushed or merged; main checkout is back on `main` and shared with another session, so the :3000 dev server doesn't show it): `chat-thread.ts` (zod-checked session thread, notes are fixed sentences by key), `chat-window.tsx` (shell), both customer panels rewritten as chats. Business panel not converted yet (step 5).
- OpenRouter key not set locally, so the AI paths are only tested with mocks.
- Still open with the user: may org members see each other's enquiries (conversations RLS says no today; proposal open question 2), and Specials starter "This weekend" was swapped for "New this week".

**Why:** user's vision is a differentiating "AI business assistant" for listers plus AI discovery for customers.
**How to apply:** build on these decisions; don't reopen them. Next up after customer side: business-side component catalog.
