# Tasks — Swipe Feed

Test first for each task: write the failing test, make it pass, refactor.

## Phase 1a — Foundations (no visible change)

- [x] 1. Extract structured detail cards from `listing-detail-panel.tsx` into
      `src/features/listings/detail-cards/` with their tests; the old panel imports them.
- [x] 2. `feed-queue.ts` reducer + tests (Design: Feed_Queue state).
- [x] 3. `session-passes.ts` and `guest-saves.ts` + tests (merge on sign-in).
- [x] 4. `resolveSwipe` + `use-swipe-gesture.ts` on pointer events; threshold tests.
- [x] 5. `media-kind.ts` (photos / none) + tests.
- [x] 6. `SWIPE_FEED` flag helpers and `?feed=1` preview. Layout wiring moves to task 11.

## Phase 1b — Homes Feed (photos)

- [x] 7. `PhotoStage` (tap-third stepping, ticks, prefetch next two) + render tests.
- [x] 8. `FeedCard` (overlay facts, Detail_Sections, static location map, sticky CTA_Bar,
      swipe off when scrolled) + render tests.
- [x] 9. `DecisionBar` (✕ / Undo / ♡) + render tests.
- [x] 10. `FeedView` (chips row, Map/Feed toggle, three mounted cards, end state, empty
      state, keyboard, polite announcements, reduced motion).
- [x] 11. Wire into `DiscoveryWorkspace` / `discovery-page.tsx`: `view` param, `listingId`
      cursor via `replace`, pin and card taps open the Feed, dim passed pins, desktop map
      follows cursor.
- [x] 12. `/listing/[id]` renders the Feed at that listing; keep metadata, view tracking,
      `intent=apply|message`. A gone listing says so and the Feed continues (8.3).
- [x] 13. Playwright flows (phone + desktop) and size gate with flag on.
      `e2e/swipe-feed.spec.ts` runs when the server has `SWIPE_FEED=on` or `preview`; the build
      needs `NEXT_PUBLIC_MAPTILER_API_KEY` set (any value, the spec stubs the style) or no results load.
- [ ] 14. Staging with `preview`, then `on`.

## Phase 1c — Retire the old detail view

- [ ] 15. Delete `ListingDetailPanel`, floating detail surfaces (including
      `floating-discovery-detail.tsx` once the Feed lives in the rail, task 27) and their
      branches/tests.
- [ ] 16. Update `PRODUCT.md` ("Map is always one tap away") and `DESIGN.md`.

## Phase 1d — Specials on the Feed

- [ ] 17. Map shopping / places / events detail content onto `FeedCard` sections
      (reuse `special-detail-content.tsx` data), chips from `section-quick-chips.tsx`
      (the chips row in the Feed is removed by task 24; chips stay on the map and list).
      Behind `SWIPE_FEED_SPECIALS`; guest saves and session passes per the design.
- [ ] 17a. Preview Specials on production (`SWIPE_FEED_SPECIALS=preview`), then `on`.
      `preview` is set in `.env.production` and `wrangler.jsonc` (PR #56); `on` waits for a
      check of the preview on production (`?feed=1`).
- [ ] 18. Retire the specials detail surface (`SpecialDetailSurface`,
      `discovery-detail-surface.tsx`) once `on` is stable.

## Phase 1e — Full-screen media (homes and Specials)

Decisions settled 30 Nov (Requirements, "full-screen media"). Do before 17a and 14 go `on`.

- [x] 24. Remove the Feed's header row (Map button, chips, counter) from `FeedView` and
      `SpecialFeedView`; drop the `chips` prop and its call sites in `discovery-page.tsx` and
      `viewport-discovery-screen.tsx`. Update the tests that look for the header.
- [x] 25. `feed-overlay-controls.tsx`: back out (Map on phones, List on desktop), position
      pill, filter pill with Clear; shared by both feeds + render tests (Requirement 1.6, 2.4,
      2.5).
- [x] 26. Media_Stage fills the card: `feed-card.tsx` and `special-feed-card.tsx` drop
      `MEDIA_HEIGHT`; the first CTA row moves onto the overlay and turns sticky once scrolled;
      contact and share move into the details. Ticks under the safe area (Requirement 4.1,
      4.2, 5.4).
- [x] 27. `DiscoveryShell` rail placement on desktop: the Feed replaces the list in the rail,
      toolbar strip hidden, no `FloatingDiscoveryDetail`, list scroll restored on close (homes
      and Specials rails) + tests (Requirement 1.5, 1.6).
- [x] 28. Screenshots and E2E: phone width, desktop 1280 / 1536px, with and without a chip
      on; reduced motion; size gate.

- [x] 29. Short-video overlay (decisions "later", 30 Nov): categories and Filters on the photo
      in one row with Map and the position, side rail for ✕ ↶ ♡, action chips, solid top strip
      while reading, frosted dock with the photo running behind it, Filters over the feed.

## Phase 2 — Video

- [ ] 19. Decide hosting (Cloudflare Stream vs R2 MP4 + poster); write the migration and RLS
      (ask before migrating the dev DB).
- [ ] 20. Lister upload (limits, MIME check, poster, transcode status).
- [ ] 21. `VideoStage` with autoplay rules (on screen, not save-data, setting on) + tests.

## Phase 3 — PDF leaflets (Specials)

- [ ] 22. Leaflet upload, storage and RLS; worker renders page images at upload.
- [ ] 23. `LeafletStage` (PhotoStage + "Open leaflet") + tests.
