# Design Document — Swipe Feed

See `requirements.md` for the settled decisions. This document says where the Feed lives,
how its state works, and how it replaces the current detail view.

## Where it plugs in today

| Today | Role | What changes |
| --- | --- | --- |
| `src/app/(discovery)/layout.tsx` → `DiscoveryWorkspace` | Keeps the map mounted across `/` and `/offers` | Also mounts Feed_View, so toggling never remounts the map |
| `src/features/map-discovery/discovery-page.tsx` (1,883 lines) | Map, search, sheet, selection, detail panel | Gains a `view` switch and hands the Feed its queue. No Feed logic is added here |
| `mobile/bottom-sheet.tsx`, `listing-carousel.tsx`, `listing-grid.tsx` | Phone results | Stay for Map_View. Tapping a card opens the Feed instead of the detail panel |
| `listing-detail-panel.tsx` (1,214 lines) | Detail view | Its structured cards move out; the panel is deleted when the flag is fully on |
| `src/app/listing/[id]/page.tsx` | Deep link | Renders the Feed opened at that listing; metadata and tracking unchanged |
| `hooks/use-favorites.ts` | Favourites store (signed-in only today) | Gains a guest layer for Save |
| `section-quick-chips.tsx`, `lib/quick-filters.ts` | Chips | Reused unchanged in Feed_View |

## New module: `src/features/swipe-feed/`

```
swipe-feed/
  feed-view.tsx            Feed_View: chips row, card stack, end state, keyboard (Requirement 10.2), saves
  feed-card.tsx            One listing: scroll container, Media_Stage, Detail_Sections, CTA_Bar
  photo-stage.tsx          Tap-third stepping, progress ticks (media-stage.tsx arrives with video)
  decision-bar.tsx         ✕ / Undo / ♡ buttons
  swipe-physics.ts         Pure: commit threshold, axis lock, velocity, tilt and stamps
  use-swipe-gesture.ts     Pointer events: drag, tap, fly-out, spring back
  feed-queue.ts            Pure reducer: queue, cursor, passes, history (undo)
  browser-storage.ts       Web Storage access that never throws; writes notify subscribers
  session-passes.ts        sessionStorage read/write of passed ids
  guest-saves.ts           localStorage saves for guests, merge on sign-in
  feed-marks.ts            Hooks for the map and chips: passed ids, guest-save ids
  feed-entry.ts            Pure: is the Feed open, and at which listing (URL + route)
  feed-summary.ts          Card overlay facts from a result or a full listing
  feed-media.ts            Photo stepping, static location map URL
  use-listing-details.ts   Full details for the current and next card; 404 → "missing"
  media-kind.ts            Pure: listing media → "photos" | "none" (video, leaflet later)
  feature-flag.ts          SWIPE_FEED modes; feature-flag.server.ts reads the env
  *.test.ts(x)             Unit and render tests beside each file
```

`src/features/listings/detail-cards/` receives `TrueMonthlyCostCard`, `MoveInCostCard`,
`BondCalculatorCard`, `PurchaseProgressTimeline`, `ListerIdentity` and the amenities block,
extracted from `listing-detail-panel.tsx` with their tests. The Feed and (until removal) the
old panel both import them, so behaviour is identical while the flag is partial.

## Feed_Queue state

The queue is derived, not fetched separately: it is the same `ListingCardModel[]` the map
and sheet already hold for the current viewport, chips, filters and sort.

```ts
type FeedState = {
  order: string[];          // listing ids from the current result set
  cursor: string | null;    // id of the card on screen
  passed: Set<string>;      // this session (Requirement 3.5)
  history: FeedAction[];    // for Undo, last N actions
};
type FeedAction = { type: "pass" | "save"; id: string };
```

- `visible = order.filter(id => !passed.has(id))`; the current card is `cursor` or the first
  visible id.
- `pass(id)` / `save(id)` push to `history` and move `cursor` to the next visible id.
- `undo()` pops `history`, un-passes or un-saves, and sets `cursor` back.
- When `order` changes (chip, filter, map move), keep `cursor` if it is still present,
  otherwise go to the first visible id (Requirement 2.2).
- Opening from a pin or `/listing/[id]` sets `cursor` to that id. If it is not in `order`
  (deep link outside the viewport), it is prepended.
- End of queue → `cursor = null` → end state (Requirement 9).
- A listing whose details return 404 is dropped from `order` (unpublished or let since the
  results loaded). If it was the one opened from a pin or link, a dismissible notice says it
  is no longer available and the Feed carries on with the area (Requirement 8.3).
  `/listing/[id]` passes its id even when the listing is gone, so a dead link takes this path.

## Around the Feed

- Passed ids live in sessionStorage; `feed-marks.ts` exposes them with
  `useSyncExternalStore`, so `MapView` and `ListingCarousel` can show those pins and result
  cards at low opacity and desaturated (and announce "passed") without loading the Feed chunk
  (Requirement 3.5).
- The "favourites" chip filters on account favourites plus guest saves on this device, only
  while the flag is on.

This reducer is pure and carries most of the unit tests.

## URL

- `view=feed` | `view=map` (existing param; `/offers` already writes `view=map`).
- `listingId=<id>` holds the Feed cursor, reusing the param `discovery-page.tsx` already reads
  for deep links. Updates use `router.replace` per card so swiping does not fill history;
  toggling view uses `push`.

## Gestures

Plain pointer events (`use-swipe-gesture.ts`), no new library. Not `motion`'s drag: the
app's `MotionProvider` loads `domMin` under reduced motion, which has no drag, and swiping must
keep working for those visitors. Writing styles straight to the element also means a drag
causes no React renders.

- The **Media_Stage** is the drag handle, with `touch-action: pan-y`: the browser keeps
  vertical scrolling, and the first 8 px of movement lock the axis (`lockAxis`), so a scroll or
  diagonal never becomes a swipe. Detail_Sections are not draggable.
- Commit when `|offset.x| > 0.3 × width`, or on a flick faster than 600 px/s that moved at
  least 24 px in the same direction; otherwise spring back (`resolveSwipe` in
  `swipe-physics.ts`).
- Swipe is disabled while `scrollTop > 0` (Requirement 4.5); taps still work.
- Fly-out animates `transform` only. Reduced motion → opacity fade. ✕ / ♡ buttons and keys
  call the same `flyOut`.
- The stamps read `--swipe-save-opacity` / `--swipe-pass-opacity` from the element.
- The click that ends a drag is swallowed, so it never presses a button inside the card.
- Photo stepping is a tap (under 8 px movement, under 300 ms) reported with its position
  across the card, so it does not fight the drag.

## Layout

Revised 30 Nov (full-screen media). The Feed has no header row: the chips row, the
Map/Feed button and the "1 / 3" counter above the card are gone, and the Media_Stage fills the
card from top to bottom.

- **Phone (< 1024px):** Feed_View fills the space between the app bar and the bottom dock,
  which both stay. Card: Media_Stage at the card's full height (`100%`, no longer
  `calc(100% - 4.75rem)`), Detail_Sections below. On the Media_Stage's bottom gradient: label,
  title, price, place, time, Decision_Bar, then the first CTA row (Specials: Book, Visit,
  Directions). Contact and share move into the Detail_Sections; nothing is pinned under the
  photo while the card is at the top. Once scrolled, the first CTA row stays sticky at the
  bottom so the actions remain in reach while reading.
- **Desktop (≥ 1024px):** the Feed **replaces the results list in the left rail**
  (`discoveryRailClassName`: 380 / 420 / 460px), not a floating card over the map. The rail's
  toolbar strip is hidden while the Feed is open, so the Media_Stage runs the rail's full
  height. The map keeps the rest of the screen and follows the cursor (highlight, pan if the
  pin is off screen). Keyboard shortcuts are shown once in a hint.
- **Controls over the Media_Stage** (`feed-overlay-controls.tsx`, shared by homes and
  Specials), on a translucent dark surface, 44px targets, under the photo ticks:
  - top left: back out, "Map" with a map icon on phones, "List" with a list icon on desktop
    (`aria-keyshortcuts="m"`). Escape does the same.
  - top right: position pill, `{index} / {total}`, `tabular-nums`.
  - when Quick_Chips are on: one filter pill ("Tonight", or "2 filters") with a Clear button.
    The chips themselves stay on Map_View and the results list.
- **Shell:** `DiscoveryShell` gains a `railDetail` slot (or `detailPlacement: "rail"`). When
  set on desktop, the shell renders that content inside the rail container instead of
  `rail ?? defaultRail`, and does not mount `FloatingDiscoveryDetail`. The list's scroll
  position is saved when the Feed opens and restored when it closes; the homes rail
  (`renderDesktopListingsPanel`) does the same through its own scroll container. A single
  listing or special opened outside the Feed (flag off) still uses the floating card.
- **Media fit:** photos and video `object-cover`; leaflet pages (phase 3) `object-contain` on
  the media surface so a price is never cropped. `media-kind.ts` picks the stage; the card
  layout does not change per kind.
- **Location in details:** a static MapTiler image (no second WebGL map) with "Open on map",
  which switches to Map_View centred on the pin.

## Saves for guests

`use-favorites.ts` redirects guests to sign-in today. The Feed wraps it:

- Signed in → existing API path, unchanged.
- Guest → `guest-saves.ts` (localStorage). First guest save shows one toast offering sign-in.
  After sign-in (`NAVIGATION_IDENTITY_EVENT`), local saves are posted to `/api/favorites` and
  cleared. The "favourites" chip includes guest saves.

## Media (phases 2 and 3)

`media-kind.ts` is introduced in phase 1 returning only `"photos"` / `"none"`, so later
phases add a kind without touching `feed-card.tsx`.

- **Video:** new storage path and table columns for one video per listing, server-checked
  MIME and size, a poster frame, and a transcode step. Hosting choice (Cloudflare Stream vs
  R2 MP4 + poster) is decided at the start of phase 2. Autoplay rules in Requirement 6.2;
  `navigator.connection.saveData` matters on South African prepaid data.
- **Leaflets:** PDF stored as-is; page images are rendered at upload in a worker and saved
  beside it, so `LeafletStage` is a `PhotoStage` with an "Open leaflet" action.

Both need migrations and reviewed RLS. Per project practice, ask before migrating the dev DB.

## Feature flag

Server-read env flag `SWIPE_FEED` (`off` | `preview` | `on`, default `off`):
`readSwipeFeedMode()` in `feature-flag.server.ts`, and `isSwipeFeedEnabled(mode, searchParams)`
in `feature-flag.ts` for either side. Wiring it into the discovery layout waits for task 11,
because the unmerged services-removal work also edits `src/app/(discovery)/layout.tsx`.
`preview` enables it only with `?feed=1`, for testing on staging. `/` and `/offers` are
prerendered, so the build reads the flag: it is committed in `.env.production`, and mirrored in
`wrangler.jsonc` `vars` for anything rendered at request time. Change both in one PR.
The DB-backed pattern in `features/live-tours/feature-flags.ts` is an alternative if the flag
must change without a deploy.

## Specials on the Feed (phase 1d)

Decisions (G7, 27 Nov): ✕ and ♡ mean the same as for homes. ✕ hides the special for
this session, and ♡ saves it (Saved Specials). Specials get their own preview step:
`SWIPE_FEED_SPECIALS` (`off` | `preview` | `on`), read the same way as `SWIPE_FEED`.

- **Where:** `ViewportDiscoveryScreen` (shopping, places, events). With the flag enabled,
  opening a special (card, pin or `detailId` link) shows `SpecialFeedView` in the shell's
  detail slot instead of `SpecialDetailSurface`, starting at that special. A Feed button
  in the results header opens it at the first result. The queue is the screen's filtered
  results (`quick.filtered`), so the quick chips and search apply to it.
- **URL:** `detailId` follows the card on screen, so a shared link opens that special.
  Closing removes it and returns focus to the opener, as the detail surface does today.
- **Card:** `SpecialFeedCard` reuses the gesture, `PhotoStage` (the special's media) and
  `DecisionBar`. The overlay shows the title, venue or shop, price and dates. Scrolling up
  shows `SpecialDetailSections` (split out of `special-detail-content.tsx`). The primary
  `SpecialActions` row (Book, Visit, Directions) sits on the Media_Stage overlay and turns
  sticky once scrolled; the secondary row (contact, share) is in the details (see Layout,
  revised 30 Nov). Each card checks
  live availability with `useSpecialDetail`, seeded from the feed item. A special that has
  ended or gone is dropped from the queue, with the same "no longer available" note as homes.
- **Saves for guests:** saved on this device (`pinpoint.feed.guest-special-saves.v1`,
  `{ category, id }`) and posted to `/api/saved-specials` after sign-in, so ♡ never
  redirects. Signed-in saves go through `SavedSpecialsProvider`.
- **Passes:** stored under their own session key (`pinpoint.feed.passed-specials.v1`), so
  the homes and Specials queues never overwrite each other.
- **Map:** the pin for the card on screen is selected, and passed pins dim, as for homes.

## Removal (after `on` is stable)

Delete `listing-detail-panel.tsx`, `discovery-detail-surface.tsx`, `SpecialDetailSurface`,
their tests and the `ListingDetailPanel` branches in `discovery-page.tsx`; update
`PRODUCT.md` and `DESIGN.md` (detail panel and map-rule text). The Feed no longer renders
inside `floating-discovery-detail.tsx` (it uses the rail, see Layout). Delete the floating
container too once no detail uses it. `SpecialDetailContent` stays for the `/offers/[id]`
and `/specials/[id]` pages.

## Testing strategy

- **Unit (Vitest):** `feed-queue` (pass, save, undo, chip change keeps or resets cursor,
  deep-link prepend, end of queue, session passes skipped), `resolveSwipe` thresholds,
  `session-passes`, `guest-saves` merge, `media-kind`, keyboard map.
- **Render (Testing Library):** `FeedCard` (article label, overlay facts, structured
  sections, CTA_Bar actions, swipe disabled when scrolled), `DecisionBar` (names, pressed
  state, Undo), `FeedView` empty and end states, chips filtering, no header row, overlay
  controls (Map on phones / List on desktop, position pill, filter pill and Clear),
  `DiscoveryShell` rendering the Feed in the rail with no floating card.
- **E2E (Playwright, phone and desktop projects):** pin → Feed at that listing; ✕ advances and
  dims the pin; Undo restores; guest ♡ keeps without redirect, merges after sign-in; scroll up
  shows CTAs; Map/Feed toggle keeps viewport; `/listing/[id]` and `intent=apply` still work;
  reduced motion. Full-screen checks: phone width (media meets the app bar and dock, no
  header row), desktop at 1280 and 1536px (Feed in the rail, pin follows, List returns to the
  same scroll position), with and without a Quick_Chip on.
- **Budget:** existing first-load JS size gate must pass with the flag on.
