---
name: services-category-removed
description: Local Services category was deleted from the app on 2026-11-27; its drop migration may still be unapplied
metadata:
  type: project
---

On 2026-11-27 the user had the whole Services category (provider listings, /services, /post/services, /admin/services, service bookings, opening hours, Piko's open-now and booking tools) removed from the code, including the DB. Branch `remove-services-category`.

The drop migration is `supabase/migrations/20261127120000_remove_services_category.sql`. On 2026-11-27 (user said "apply locally") it was applied to the local dev DB with `npx supabase migration up --local`; backup `/tmp/pre-remove-services-20261127.dump` in the container. Production has **not** had it; ask first (see [[local-db-test-plans]]). It deletes data and must run after the app build without Services is live. The enum value `service_booking_update` was deliberately left in `notification_type`.

**Why:** the user decided to drop the category entirely, not hide it.
**How to apply:** don't reintroduce service branches in shared discovery/media/notification functions; old `scripts/db/verify-*` scripts that rebuild pre-removal schemas still mention services on purpose.
