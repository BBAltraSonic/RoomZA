---
name: local-db-test-plans
description: State of the local Supabase dev DB and how to run supabase/tests/*.sql plans safely
metadata:
  type: reference
---

On 2026-11-23, with the user's OK, the local dev DB (container `supabase_db_roomza`) was brought fully up to date with `npx supabase migration up --include-all --local` (`--include-all` because 20261003081807 had been applied out of order). Backup taken first: `/tmp/pre-viewing-hours-20261123.dump` inside the container. Before that it lagged at 20261003. Always ask before migrating it again. On 2026-11-24 (user approved) the assistant migrations 20261124120000–20261124120200 were applied, plus two missed service-booking ones (20261123140000/140100); backups `/tmp/pre-assistant-20261124.dump` and `/tmp/pre-assistant-reminders-20261124.dump` in the container. Later on 2026-11-24 (user said "run") 20261124120300_assistant_policy_drafts was applied, backup `/tmp/pre-policy-drafts-20261124.dump`; it was a no-op locally because the dev DB has no `trust_documents` rows (no privacy/ai-policy docs to draft against). Plans that only `begin … rollback` (like supabase/tests/assistant-business-test-plan.sql) can be piped straight in: `docker exec -i supabase_db_roomza psql -U postgres -h 127.0.0.1 -v ON_ERROR_STOP=1 < plan.sql`. Published listing fixtures need `metadata` with `publicContact` + `contactConsent` or the guest-contact guard rejects them.

Gotcha: an earlier session applied the services migration as `supabase_admin`, leaving 3 service tables and 11 service functions owned by `supabase_admin`, so later migrations (run as `postgres`) failed with "must be owner". They were reassigned to `postgres`. If "must be owner" shows up again, check `pg_get_userbyid(relowner)` for stray `supabase_admin` objects in public/private.

Also seen 2026-11-23: two intermittent Postgres segfaults (signal 11) while PostgREST ran `public.touch_presence` (presence heartbeat). It could not be reproduced by calling the same prepared query directly; cause unknown.

Running a plan without touching the dev DB: superuser login needs `-h 127.0.0.1 -U supabase_admin` with `PGPASSWORD=postgres`. pg_dump → `create database <scratch>` → pg_restore (only pg_cron errors expected). Add a stub `cron` schema (`cron.job` plus `schedule`/`unschedule`) because pg_cron exists only in `postgres`. Apply missing migrations with `psql -v ON_ERROR_STOP=1`, run the plan, drop the scratch DB. From Git Bash set `MSYS_NO_PATHCONV=1`, and use PowerShell for `docker cp` from Windows paths.

Seeded test accounts: `landlordNN@roomza.test` / `renterNN@roomza.test`, password from scripts/db/generate-seed.ts. See [[cloudflare-deploy-gotchas]] for other local quirks.
