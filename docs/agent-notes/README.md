# Agent notes

Notes Claude kept in its local memory while working on RoomZA, copied here on
2026-12-10 when development moved off the old Windows PC so that cloud and phone
sessions see them too. Read the note that matches your task before starting it.

They were written on that PC: anything about the local Docker Supabase
(`supabase_db_roomza`, 127.0.0.1:54321), Windows paths, junctions or the
:3000 dev server describes a machine that no longer exists. Treat those as
history, and check the code before relying on a file or command a note names.

Keep this folder current: when you learn something durable (a decision the user
made, a gotcha that cost several attempts), update the matching note or add one,
and add a line for it below. `[[name]]` links point at the note whose `name:` is
that slug.

- [pstack workflow](./pstack-workflow.md) — pstack replaced the plan, research and review skills; user starts it with /pstack:poteto-mode
- [Cloudflare deploy gotchas](./cloudflare-deploy-gotchas.md) — network flags, source-map upload and size-gate steps needed for deploy:cf on this machine
- [Worktree dev server](./worktree-dev-server.md) — :3000 serves main checkout; junction node_modules + `--webpack` on :3001 to verify a worktree
- [Pinpoint AI assistant decisions](./pinpoint-ai-assistant-decisions.md) — settled choices for the A2UI side-panel assistant: no reply drafting, customer side first
- [Local DB test plans](./local-db-test-plans.md) — dev DB fully migrated 2026-11-23 (ask before migrating again); ownership gotcha, touch_presence segfaults, scratch-DB recipe
- [Services category removed](./services-category-removed.md) — deleted 2026-11-27; drop migration 20261127120000 applied to local dev DB only, not production
- [Piko mascot decisions](./piko-mascot-decisions.md) — meerkat voice of the assistant: plain English, professional on lister side, art is final
- [Handoff order of work](./handoff-order-of-work.md) — handoffs leave nothing deferred: every leftover is a gate closed (done or user-answered) before any phase work
- [Swipe feed specials decisions](./swipe-feed-specials-decisions.md) — 1d answers: ♥/✕ same as homes, specials get their own preview step
