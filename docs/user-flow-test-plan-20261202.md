# Pinpoint user-flow test plan

Mapped from the code at the 1 December 2026 release (#71–#80). Supersedes `user-flow-catalogue-20261014.md`, which still lists removed features.

Status column: `todo` · `pass` · `fail` · `blocked` · `fixed` (with commit). Update it as you test.

## Known issues found while mapping

- **Landlords cannot set viewing hours.** #70 removed the Instant Connect panel, the only place `ViewingHoursEditor` (`src/features/showings/viewing-hours-editor.tsx`) was rendered. Renters see “This landlord hasn’t set viewing hours yet” (C03, C04). **Fixed in f19ad3f.**
- **`/issue4-test`** is a public browser-test page with a fake listing, still in the production build. **Removed in 6a9e45d.**

## Removed on purpose (not bugs)

Services (#53), blog (#41), voice/video calls (#70), live tours and video viewings (#70), instant viewings and availability badges (#70), amenities and utility-cost cards (#70), phone/email contact — WhatsApp only (#70), Pinpoint Assistant / Piko hidden (#64), `view=map`/`view=feed` (#60, #61), version history in Specials editors (#70).

## Explore homes

The swipe feed on / with the map beside it. Start signed out.

### D01 Open the feed and decide

- **Who:** Guest
- **Start:** `/`
- **Steps:**
  1. Wait for the first card.
  2. Swipe left or press ← to pass; swipe right or press → to save.
  3. Press Z or tap Undo.
- **Expect:** Next card appears each time; Undo brings the last card back; passed homes dim on the map.
- **Status:** pass
- **Notes:** e2e/swipe-feed.spec.ts, phone and desktop: pass, save, Undo, passed pin dims.

### D02 Switch Rent and Buy

- **Who:** Guest
- **Start:** `/`
- **Steps:**
  1. Pick an area, then switch to Buy and back to Rent.
- **Expect:** Area and filters that apply to both stay; prices switch between /mo and sale price.
- **Status:** pass
- **Notes:** e2e/guest-flows.spec.ts: beds filter kept across Buy and back; /month only on rentals.

### D03 Search a location

- **Who:** Guest
- **Start:** `/`
- **Steps:**
  1. Tap the location header and type part of a suburb, e.g. “Rondeb”.
  2. Pick a suggestion, then try one of the nearby areas it offers.
  3. Clear the search.
- **Expect:** Map flies to the place, the header names the area live, the feed reloads for that area.
- **Status:** pass
- **Notes:** Typing “Rondeb” suggests Rondebosch; picking it names it in the header and the feed searches there (e2e/guest-flows.spec.ts, faked place search). Nearby-area suggestions need real place data.

### D04 Move the map (desktop)

- **Who:** Guest
- **Start:** `/`
- **Steps:**
  1. Pan and zoom the map beside the feed.
  2. Watch the numbered pins and the feed.
  3. Pan to an empty area (e.g. the Karoo).
- **Expect:** Feed follows the map; pins are numbered in feed order; an empty area widens the search instead of showing nothing.
- **Status:** pass
- **Notes:** Numbered pins follow the feed order and a pin opens its home (e2e/swipe-feed.spec.ts). Widening an empty area is covered by Vitest (discovery-page.states.test.tsx); real panning to an empty region needs map tiles and data.

### D05 Feed / Map switch (phone)

- **Who:** Guest
- **Start:** `/`
- **Steps:**
  1. At phone width, switch to Map, move it, switch back to Feed.
- **Expect:** Switch sits over the map; your place in the feed is kept.
- **Status:** pass
- **Notes:** e2e/swipe-feed.spec.ts phone map flow: Feed/Map switch over the map, place kept, Back returns.

### D06 Filters and quick chips

- **Who:** Guest
- **Start:** `/`
- **Steps:**
  1. Open filters: price, bedrooms, bathrooms, property type. Apply.
  2. Use a quick chip under the tabs.
  3. Reload the page, then tap Clear filters.
- **Expect:** Results match the filters; filters survive reload via the URL; Clear filters resets everything.
- **Status:** fixed: 6bcf37b
- **Notes:** Filters work, survive reload and clear (e2e/guest-flows.spec.ts). The screen-reader count read “2 homes shown for all.”; now “2 homes shown.”

### D07 Open a home's details

- **Who:** Guest
- **Start:** `/`
- **Steps:**
  1. Open a card's details.
  2. Open photos full screen and page through.
  3. Check facts, rooms and parking, lease, deposit note, location map.
  4. Close.
- **Expect:** Location map isn't blank; closing returns to the same card with focus on it.
- **Status:** blocked: question
- **Notes:** Details show the facts, address and a drawn location map, and scrolling back returns to the same card (e2e/guest-flows.spec.ts). There is no full-screen photo viewer, and photos after the first can only be reached by tapping the photo: keyboard and screen-reader users hear “photo 1 of 5” but can't move on. Adding previous/next photo buttons changes the card, so it's your call.

### D08 Share and open a listing link

- **Who:** Guest
- **Start:** `/listing/{id}`
- **Steps:**
  1. Share or copy a listing link.
  2. Open it in a private window.
  3. Try a made-up listing ID.
- **Expect:** Link opens the listing on the map; unknown ID shows “This listing is no longer available”, not a crash.
- **Status:** pass
- **Notes:** Unknown ID says “That listing is no longer available.” and carries on (e2e/swipe-feed.spec.ts). Share button is covered by listing-detail-panel.share.test.tsx; opening a real listing link waits for a backend.

### D09 Save as a guest, then sign in

- **Who:** Guest
- **Start:** `/`
- **Steps:**
  1. Signed out, save two homes from the feed.
  2. Sign in as A.
  3. Open /saved.
- **Expect:** No sign-in interruption while swiping; both homes appear in Saved after signing in.
- **Status:** blocked: needs a signed-in account
- **Notes:** Saving as a guest without a sign-in prompt passes (e2e/swipe-feed.spec.ts). Checking the saves appear after signing in needs a test backend.

### D10 No results, offline and retry

- **Who:** Guest
- **Start:** `/`
- **Steps:**
  1. Filter to something impossible (R1 max rent).
  2. Go offline in DevTools and move the map; go online and retry.
- **Expect:** Empty state explains and offers “Change area”; offline shows an error with a working retry.
- **Status:** fixed: 2ed5101
- **Notes:** A failed or offline search said “No listings in this area yet” with no retry. Now “Listings couldn't load” with Try again (e2e/guest-flows.spec.ts).

### D11 Keyboard controls

- **Who:** Guest
- **Start:** `/`
- **Steps:**
  1. Use ← → Z with no mouse.
  2. Press M or Escape where the feed has a way out.
  3. Type in the search box and press ← →.
- **Expect:** Keys act on the feed but not while typing or while a dialog is open.
- **Status:** pass
- **Notes:** ← → and Z act on the feed; typing in search does not move it (e2e/guest-flows.spec.ts, e2e/swipe-feed.spec.ts).

### D12 Old links still land

- **Who:** Guest
- **Start:** `/listings`
- **Steps:**
  1. Visit /listings, /?view=map, /journey, /login, /signup, /register, /dashboard, /live-tours/anything, /viewings/anything/live, /lister/{id}.
- **Expect:** Each redirects to its current page (map, /applications?view=progress, /auth, /post/listings, /viewings, /u/username).
- **Status:** blocked: /lister needs a backend
- **Notes:** All old links redirect correctly (e2e/guest-flows.spec.ts). /listings was still a list page; per your call it now redirects to the map, keeping ?mode= (a678c40). /lister/{id} needs the service-role key to look up the username.

### D13 Neighbourhood page

- **Who:** Guest
- **Start:** `/neighborhoods/{slug}`
- **Steps:**
  1. Open a real neighbourhood slug, then a fake one.
- **Expect:** Real slug shows its page; fake slug shows a proper 404.
- **Status:** blocked: needs a test database
- **Notes:** A fake slug shows a proper “Page not found”. A real slug needs neighbourhood data.

## Explore Specials, Places, Events

/offers with the Specials, Places (?kind=tourism) and Events (?kind=event) tabs.

### S01 Switch to Specials, Places, Events

- **Who:** Guest
- **Start:** `/offers`
- **Steps:**
  1. From homes, switch to Specials, then Places, then Events, then back to homes.
- **Expect:** The area you were looking at carries across; each tab shows its own feed; the map stays.
- **Status:** fixed: 83ba38b
- **Notes:** Area carries from homes to Specials, Places, Events and back, with the map kept (e2e/guest-flows.spec.ts). A failed Specials search said “No specials in this area yet”; now “Specials couldn't load” with Try again. Places and Events sit in the Filters panel while the feed is open.

### S02 Read a special

- **Who:** Guest
- **Start:** `/offers`
- **Steps:**
  1. Open a special: terms, price, validity dates, photo gallery.
  2. Tap Directions.
  3. Tap the WhatsApp button.
- **Expect:** Full terms and dates show; Directions opens a maps destination (not JSON); contact is WhatsApp only.
- **Status:** blocked: needs a test database
- **Notes:** Special pages are rendered on the server from the database, so they can't be faked in the browser.

### S03 Save a special

- **Who:** Guest
- **Start:** `/offers`
- **Steps:**
  1. Save a special as a guest, sign in, open /saved?tab=specials.
  2. Unsave it.
- **Expect:** Saved special appears under the Specials tab and disappears on unsave.
- **Status:** blocked: needs a signed-in account
- **Notes:** The guest half (save without signing in) needs a special in the feed, which needs data; the signed-in half needs an account.

### S04 Open special, place and event links

- **Who:** Guest
- **Start:** `/offers/{id}`
- **Steps:**
  1. Open a shopping special at /offers/{id} and a place or event at /specials/{id}.
  2. Try a non-UUID id.
- **Expect:** Valid links render details; a bad id shows 404.
- **Status:** blocked: valid links need data
- **Notes:** /specials/{bad id} shows “Page not found”. /offers/{bad id} keeps its friendly “This offer link doesn't work” page (your call). Both answer HTTP 200 with noindex because the root loading.tsx streams every page; that is app-wide, not specific to offers.

### S05 Scheduled and expired items

- **Who:** Guest
- **Start:** `/offers`
- **Steps:**
  1. Find (or create in O01) a special that starts tomorrow and one that has ended.
  2. Open their links directly.
- **Expect:** Neither shows in the feed; the ended one says it has ended.
- **Status:** blocked: needs a test database
- **Notes:** Needs specials seeded with start and end dates (use dates in the seed, not real time).

### S06 Report a special

- **Who:** Guest
- **Start:** `/offers/{id}`
- **Steps:**
  1. Tap Report signed out, sign in, finish the report.
- **Expect:** You come back to the special with the report form, and get a clear success message.
- **Status:** blocked: needs a signed-in account

## Account and sign-in

/auth and everything around it.

### A01 Register with email

- **Who:** Guest
- **Start:** `/auth`
- **Steps:**
  1. Submit empty, then a bad email, then a short password.
  2. Register properly and accept the terms.
- **Expect:** Each error names the field and the fix; after sign-up you land on onboarding. No role picker.
- **Status:** todo

### A02 Onboarding

- **Who:** Renter / buyer (A)
- **Start:** `/onboarding`
- **Steps:**
  1. Pick “Find a home”. Repeat with a new account picking “List” and “Sell”.
- **Expect:** Each choice lands on its matching page; every account can still save, apply and list.
- **Status:** todo

### A03 Sign in and come back

- **Who:** Guest
- **Start:** `/saved`
- **Steps:**
  1. Signed out, open /saved, /messages, /post/listings, /settings.
- **Expect:** Each sends you to /auth?redirect=… and back to that exact page after sign-in.
- **Status:** todo

### A04 Google sign-in

- **Who:** Guest
- **Start:** `/auth`
- **Steps:**
  1. Continue with Google and finish.
  2. Try again and cancel on Google's screen.
- **Expect:** Success returns you signed in; cancelling shows “Authentication failed. Please sign in again.” with a way back.
- **Status:** todo

### A05 Forgot and reset password

- **Who:** Guest
- **Start:** `/auth/forgot-password`
- **Steps:**
  1. Request a reset email and open the link.
  2. Set a new password.
  3. Open the same link again.
- **Expect:** You see “Password updated. Sign in with your new password.”; the old link is refused.
- **Status:** todo

### A06 Wrong password, repeated

- **Who:** Guest
- **Start:** `/auth`
- **Steps:**
  1. Enter a wrong password several times.
- **Expect:** Clear error each time; throttling kicks in without locking out the real owner forever.
- **Status:** todo

### A07 Two-step sign-in (MFA)

- **Who:** Renter / buyer (A)
- **Start:** `/settings/security`
- **Steps:**
  1. Turn on an authenticator.
  2. Sign out and in: enter a wrong code, then the right one.
- **Expect:** You're asked for a code at /auth/mfa; wrong codes are explained; right code signs you in.
- **Status:** todo

### A08 Passkey

- **Who:** Renter / buyer (A)
- **Start:** `/settings/connections`
- **Steps:**
  1. Create a passkey, rename it, sign out and sign in with it, then remove it.
- **Expect:** Each step confirms; signing in with the passkey works; removed passkey no longer works.
- **Status:** todo

### A09 New policy acceptance

- **Who:** Renter / buyer (A)
- **Start:** `/policy-acceptance`
- **Steps:**
  1. When a new policy version is published (see X11), sign in.
- **Expect:** You must accept before continuing, then land where you were going.
- **Status:** todo

### A10 Sign out

- **Who:** Renter / buyer (A)
- **Start:** `/auth/sign-out`
- **Steps:**
  1. Sign out, then press Back.
- **Expect:** Private pages don't show cached data; they send you to sign-in.
- **Status:** todo

### A11 Suspended account

- **Who:** A + B together
- **Start:** `/account-suspended`
- **Steps:**
  1. Admin suspends B (X06). B refreshes any page.
  2. Admin restores B.
- **Expect:** B sees the suspended notice on every page and API calls fail with “Account access is suspended.”; restoring brings normal access back.
- **Status:** todo

## Contact and viewings

Two browsers: A as renter, B as the listing's landlord.

### C01 Contact as a guest

- **Who:** Guest
- **Start:** `/listing/{id}`
- **Steps:**
  1. Signed out, tap Contact.
- **Expect:** “Sign in to contact” takes you to sign-in and back to the same sheet.
- **Status:** todo

### C02 Message the landlord

- **Who:** A + B together
- **Start:** `/listing/{id}`
- **Steps:**
  1. A: Contact → Message the landlord, send a message.
  2. B: watch the dock's Messages badge and open the chat.
- **Expect:** Conversation opens with listing context; B receives it live; unread badge counts and clears when read.
- **Status:** todo

### C03 Book a viewing

- **Who:** A + B together
- **Start:** `/listing/{id}`
- **Steps:**
  1. A: Contact → Book a viewing, pick a slot.
  2. From a third account, try the same slot.
- **Expect:** A's booking shows for both; the second booking is refused as taken.
- **Known issue:** Likely blocked: there's no screen for B to set viewing hours (see C04).
- **Status:** blocked: needs a test database
- **Notes:** Booking needs real accounts. The database refuses a second live booking of the same slot (unique index showing_requests_one_live_per_landlord_slot_uidx), but that is not yet exercised.

### C04 Landlord sets viewing hours

- **Who:** Lister (B)
- **Start:** `/dashboard/viewings`
- **Steps:**
  1. Look for a place to set weekly viewing hours.
- **Expect:** B can set hours that renters then book.
- **Known issue:** No screen offers this since #70. Mark Fail or Blocked.
- **Status:** fixed: f19ad3f
- **Notes:** Editor is back under “When renters can book” on /dashboard/viewings. Checked with a page test; saving against a real database waits for a test backend.

### C05 Showing request inbox

- **Who:** A + B together
- **Start:** `/post/listings`
- **Steps:**
  1. A sends a showing request.
  2. B: answer it from the banner on any /post or /dashboard page.
- **Expect:** A's sheet moves from “Waiting for the landlord to respond.” to “Accepted.”
- **Status:** todo

### C06 WhatsApp contact

- **Who:** Guest
- **Start:** `/listing/{id}`
- **Steps:**
  1. On a listing whose owner allowed guest enquiries, tap Direct contact.
- **Expect:** Opens WhatsApp with “Hi, I'd like to enquire about …” prefilled; no phone or email shown anywhere.
- **Status:** todo

### C07 Conversations

- **Who:** A + B together
- **Start:** `/messages`
- **Steps:**
  1. Send an empty message and a very long one.
  2. Go offline, send, go online.
  3. Refresh the chat.
- **Expect:** Empty is blocked; long is handled; offline send fails visibly and retries; history survives refresh with no duplicates.
- **Status:** todo

### C08 Viewings list

- **Who:** Renter / buyer (A)
- **Start:** `/viewings`
- **Steps:**
  1. Open your viewings list.
  2. Open an old video viewing if one exists.
- **Expect:** Upcoming in-person viewings show; old video viewings say video is no longer offered and suggest messaging the owner.
- **Status:** todo

## Rental application

From a listing or the Rental journey at the top of a chat.

### R01 Apply now

- **Who:** Renter / buyer (A)
- **Start:** `/listing/{id}`
- **Steps:**
  1. Tap Apply now.
  2. Fill details, income, employment, move-in date, household size; try a past move-in date and zero income.
- **Expect:** One question per screen; invalid answers explain the fix and keep you on that step.
- **Status:** todo

### R02 Upload documents

- **Who:** Renter / buyer (A)
- **Start:** `Apply form`
- **Steps:**
  1. Add an ID and a payslip.
  2. Try a wrong file type and an oversized file.
  3. Replace one.
- **Expect:** Bad files are refused with the limit stated; replacements stick.
- **Status:** todo

### R03 Submit once

- **Who:** Renter / buyer (A)
- **Start:** `Apply form`
- **Steps:**
  1. On Slow 4G, double-click Submit.
- **Expect:** One application is created; you see a success state.
- **Status:** todo

### R04 Who can't apply

- **Who:** Lister (B)
- **Start:** `/listing/{own id}`
- **Steps:**
  1. B tries to apply to B's own listing.
  2. A applies twice to the same listing.
- **Expect:** Both are refused with a clear reason.
- **Status:** todo

### R05 Applications and progress

- **Who:** Renter / buyer (A)
- **Start:** `/applications`
- **Steps:**
  1. Open the list, then ?view=progress.
  2. Try with an account that has none.
- **Expect:** Each application shows its stage and timeline; empty state points to the map.
- **Status:** todo

### R06 Fix a step from the chat

- **Who:** Renter / buyer (A)
- **Start:** `/messages/{id}`
- **Steps:**
  1. Open Rental journey in the chat.
  2. Edit details; Add documents.
- **Expect:** Changes save and the journey updates without a reload.
- **Status:** todo

### R07 Landlord moves it along

- **Who:** A + B together
- **Start:** `/messages/{id}`
- **Steps:**
  1. B: Start review → Shortlist → propose viewing times → mark viewed → Approve (or Reject).
  2. A: watch the journey and notifications after each step.
- **Expect:** A sees each stage change and gets a notification for it.
- **Status:** todo

### R08 Drafted reminders

- **Who:** A + B together
- **Start:** `/messages/{id}`
- **Steps:**
  1. While waiting on the other side, tap a reminder (e.g. “Ask for documents”, “Invite to apply”).
- **Expect:** The draft lands in the message box for editing; nothing is sent until you press Send.
- **Status:** todo

### R09 Withdraw

- **Who:** Renter / buyer (A)
- **Start:** `/applications`
- **Steps:**
  1. Withdraw an active application.
- **Expect:** Confirmation first; status becomes Withdrawn for both A and B.
- **Status:** todo

### R10 Active application cap

- **Who:** Renter / buyer (A)
- **Start:** `/listing/{id}`
- **Steps:**
  1. Submit five active applications, then try a sixth.
- **Expect:** The sixth is refused, explaining the limit of five.
- **Status:** todo

### R11 Applicant queue

- **Who:** Lister (B)
- **Start:** `/dashboard/applicants`
- **Steps:**
  1. Open all applicants, then one listing's /dashboard/listings/{id}/applicants.
  2. Open an applicant's document.
- **Expect:** B sees only applicants to B's own listings; documents open through a short-lived link.
- **Status:** todo

## Deposits

Rental deposits through Paystack test mode. Needs an approved application (R07).

### P01 Landlord adds bank details

- **Who:** Lister (B)
- **Start:** `/settings/payouts`
- **Steps:**
  1. Before adding details, check B's deposit panel.
  2. Add bank details.
- **Expect:** Panel first says “Add bank details to collect the deposit”; after saving it's ready.
- **Status:** todo

### P02 Pay the deposit

- **Who:** Renter / buyer (A)
- **Start:** `/applications?view=progress`
- **Steps:**
  1. Tap Pay deposit and read the fee note.
  2. Pay with the Paystack test card and return.
- **Expect:** Card-fee estimate is shown before paying; “Confirming your payment” updates by itself to the held state.
- **Status:** todo

### P03 Abandon checkout

- **Who:** Renter / buyer (A)
- **Start:** `/applications?view=progress`
- **Steps:**
  1. Start payment and close Paystack.
- **Expect:** Button reads “Continue to payment” and resumes the same checkout.
- **Status:** todo

### P04 Confirm move-in

- **Who:** A + B together
- **Start:** `/applications?view=progress`
- **Steps:**
  1. A: “Did you move in?” → I've moved in → confirm.
- **Expect:** A sees Moved in; B sees “Payout of R… on its way”, then “Paid out”.
- **Status:** todo

### P05 Not satisfied

- **Who:** A + B together
- **Start:** `/applications?view=progress`
- **Steps:**
  1. A: I'm not satisfied → confirm.
  2. B: contest within 24 hours (second run: don't respond).
- **Expect:** Contested: both see “Deposit under review”. No response: refund to A's card.
- **Status:** todo

### P06 Cancel before move-in

- **Who:** Renter / buyer (A)
- **Start:** `/applications?view=progress`
- **Steps:**
  1. Cancel and get a refund.
- **Expect:** A gets the deposit back minus the card fee shown earlier.
- **Status:** todo

### P07 Landlord refunds in full

- **Who:** Lister (B)
- **Start:** `/post/listings`
- **Steps:**
  1. B cancels and refunds the deposit.
- **Expect:** A sees the full amount returning.
- **Status:** todo

## Buying a home

Sale listings: switch the feed to Buy.

### B01 Bond calculator

- **Who:** Guest
- **Start:** `/listing/{sale id}`
- **Steps:**
  1. Change deposit, rate, term; enter letters and negatives.
- **Expect:** Repayment updates; invalid input is explained, not shown as NaN.
- **Status:** todo

### B02 Contact the seller

- **Who:** A + B together
- **Start:** `/listing/{sale id}`
- **Steps:**
  1. A: Contact → Message the seller.
  2. A opens /purchases.
- **Expect:** Conversation opens; the home appears in Purchases with its stage.
- **Status:** todo

### B03 Seller pipeline

- **Who:** Lister (B)
- **Start:** `/dashboard/buyers`
- **Steps:**
  1. Move a buyer Interested → Negotiating → Accepted / Declined.
  2. Add a private note.
- **Expect:** A sees the stage change; A never sees the private note.
- **Status:** todo

### B04 Purchase viewing

- **Who:** A + B together
- **Start:** `/messages/{id}`
- **Steps:**
  1. B proposes viewing times; A picks one.
- **Expect:** Booked viewing shows for both and in /viewings.
- **Status:** todo

### B05 Progress survives reload

- **Who:** Renter / buyer (A)
- **Start:** `/purchases`
- **Steps:**
  1. Tick a milestone, reload, sign in on another browser.
- **Expect:** Milestones persist everywhere.
- **Status:** todo

## List a home

The card wizard: Basics → Details → Photos → Publish.

### L01 Start a listing

- **Who:** Lister (B)
- **Start:** `/post`
- **Steps:**
  1. Pick Property. Answer listing type, property type, headline and price, location.
- **Expect:** Progress bar advances; a private draft exists after Location.
- **Status:** todo

### L02 Rooms, lease and costs

- **Who:** Lister (B)
- **Start:** `Wizard`
- **Steps:**
  1. Rooms and parking; then utilities, lease, availability date, deposit, admin fee.
  2. Leave a required field blank and continue.
- **Expect:** Errors send you to the screen that fixes them.
- **Status:** todo

### L03 Photos

- **Who:** Lister (B)
- **Start:** `Wizard`
- **Steps:**
  1. Upload several photos, delete one, try a PDF and a huge image, go offline mid-upload.
- **Expect:** Bad files refused with reason; failed upload can be retried.
- **Status:** todo

### L04 Guest enquiries

- **Who:** Lister (B)
- **Start:** `Wizard`
- **Steps:**
  1. Add a WhatsApp number and confirm permission to show it.
- **Expect:** Preview shows “Public WhatsApp”; without permission it says permission isn't confirmed.
- **Status:** todo

### L05 Review and publish

- **Who:** Lister (B)
- **Start:** `Wizard`
- **Steps:**
  1. Open Review with something missing, then fix it and Publish.
  2. Find the home on the map as a guest.
- **Expect:** Checklist blocks publishing and links to the gap; published home appears in the feed.
- **Status:** todo

### L06 Leave and resume a draft

- **Who:** Lister (B)
- **Start:** `/post/listings`
- **Steps:**
  1. Close the tab mid-wizard. Reopen the draft from My listings.
- **Expect:** You return to where you left off with answers kept.
- **Status:** todo

### L07 Edit and conflicting edits

- **Who:** Lister (B)
- **Start:** `/dashboard/listings/{id}/edit`
- **Steps:**
  1. Edit a published listing in two tabs; save both.
- **Expect:** First save wins; the second gets a clear conflict message instead of overwriting.
- **Status:** todo

### L08 My listings lifecycle

- **Who:** Lister (B)
- **Start:** `/post/listings`
- **Steps:**
  1. Filter by category. Unpublish, archive, restore, duplicate, delete a listing.
- **Expect:** Destructive actions ask first; each status change shows; no extra drafts appear.
- **Status:** todo

## List a Special, Place or Event

One question per screen. Approval needs an admin (X04).

### O01 Create a shopping special

- **Who:** Lister (B)
- **Start:** `/post/offers`
- **Steps:**
  1. Title; conditions (tap the chips); dates with Now / Tomorrow / This Saturday and a duration; price; shop; exact spot; photos; WhatsApp; Review.
  2. Try an end before the start, and a nonsense price.
- **Expect:** Each issue is named on its screen (e.g. “Check the price, or clear both boxes.”).
- **Status:** todo

### O02 Submit for review

- **Who:** Lister (B)
- **Start:** `/post/offers/{id}`
- **Steps:**
  1. Confirm you're allowed to post it and submit.
- **Expect:** Status shows pending; the editor tells you it's waiting for review.
- **Status:** todo

### O03 Approved and rejected

- **Who:** A + B together
- **Start:** `/post/offers/{id}`
- **Steps:**
  1. Admin approves one and rejects another with a correction.
  2. B opens both.
- **Expect:** Approved one is live on /offers; rejected one shows the admin's correction and can be fixed and resubmitted.
- **Status:** todo

### O04 Edit or withdraw a live special

- **Who:** Lister (B)
- **Start:** `/post/offers/{id}`
- **Steps:**
  1. Change the terms of a live special; separately, withdraw one.
- **Expect:** A material change goes back to review; withdrawn special leaves the feed.
- **Status:** todo

### O05 Create a place

- **Who:** Lister (B)
- **Start:** `/post/entries/tourism`
- **Steps:**
  1. About, dates, price, venue, exact spot, photos, contact, review; submit.
- **Expect:** Draft and submission show under Your Places.
- **Status:** todo

### O06 Create an event

- **Who:** Lister (B)
- **Start:** `/post/entries/event`
- **Steps:**
  1. Same steps, with 2 hours / 4 hours / All day / 3 days durations.
- **Expect:** Event shows under Your Events; after approval it appears in the Events tab.
- **Status:** todo

### O07 Start and end times

- **Who:** Guest
- **Start:** `/offers`
- **Steps:**
  1. Approve a special starting in 10 minutes and ending soon after.
- **Expect:** It appears at start time and disappears at end time without a redeploy.
- **Status:** todo

## Organisations and imports

Optional for single listers; needed for agencies.

### G01 Create an organisation

- **Who:** Lister (B)
- **Start:** `/dashboard/organization`
- **Steps:**
  1. Create it and add an office.
  2. Try a button before its form is complete.
- **Expect:** Forms explain what's missing instead of greying buttons out.
- **Status:** todo

### G02 Invite a member

- **Who:** Account C
- **Start:** `/organization/invite`
- **Steps:**
  1. B invites C. Open the invite signed in as A, then as C.
  2. B revokes a second invite; open it.
- **Expect:** Wrong account is refused; C joins; revoked invite explains it's no longer valid.
- **Status:** todo

### G03 Import listings

- **Who:** Lister (B)
- **Start:** `/dashboard/imports/new`
- **Steps:**
  1. Upload a CSV or XLSX. Map columns, set defaults.
  2. Fix row errors, handle duplicates, attach images.
  3. Commit as drafts; download the report.
- **Expect:** Blockers stop commit; drafts appear in My listings; report downloads.
- **Status:** todo

### G04 Resume and roll back

- **Who:** Lister (B)
- **Start:** `/dashboard/imports`
- **Steps:**
  1. Leave an import mid-way and reopen it.
  2. Roll back a committed import.
- **Expect:** Resumes at the same step; rollback removes its drafts.
- **Status:** todo

## Profile, saved, notifications, settings

Signed in as A unless noted.

### F01 Profile overview

- **Who:** Renter / buyer (A)
- **Start:** `/profile`
- **Steps:**
  1. Check the “needs attention” items and every link.
- **Expect:** Each link goes somewhere real.
- **Status:** todo

### F02 Edit profile

- **Who:** Renter / buyer (A)
- **Start:** `/profile/edit`
- **Steps:**
  1. Save invalid then valid values. Visit /settings/profile.
- **Expect:** Validation is clear; /settings/profile redirects here.
- **Status:** todo

### F03 Public profile

- **Who:** Guest
- **Start:** `/u/{username}`
- **Steps:**
  1. Open B's profile signed out, then as A: block and mute, then undo.
- **Expect:** Shows B's listings; block stops contact until unblocked.
- **Status:** todo

### F04 Documents

- **Who:** Renter / buyer (A)
- **Start:** `/profile/documents`
- **Steps:**
  1. Upload, download, delete. Paste a document link into B's browser.
- **Expect:** Only A can open A's documents.
- **Status:** todo

### F05 Verification, reviews, activity

- **Who:** Renter / buyer (A)
- **Start:** `/profile/verification`
- **Steps:**
  1. Open /profile/verification, /profile/reviews, /profile/activity.
- **Expect:** States are explained; no claims of external ID checks; activity pages through.
- **Status:** todo

### F06 Saved

- **Who:** Renter / buyer (A)
- **Start:** `/saved`
- **Steps:**
  1. Switch Homes / Specials tabs, unsave items, empty both.
- **Expect:** Empty states explain what Saved is for.
- **Status:** todo

### N01 Notification popup

- **Who:** Renter / buyer (A)
- **Start:** `Bell / dock`
- **Steps:**
  1. Trigger a message from B. Open the popup; open the item; mark all read.
- **Expect:** Badge counts correctly and clears; each item opens the right page.
- **Status:** todo

### N02 Notification history

- **Who:** Renter / buyer (A)
- **Start:** `/profile/notifications`
- **Steps:**
  1. Filter All / Unread and page back.
- **Expect:** Filters and paging work after refresh.
- **Status:** todo

### N03 Notification settings

- **Who:** Renter / buyer (A)
- **Start:** `/settings/notifications`
- **Steps:**
  1. Change channels and frequency; enable then deny browser push.
- **Expect:** Mandatory categories can't be turned off; denied push explains how to re-enable.
- **Status:** todo

### N04 Privacy requests

- **Who:** Renter / buyer (A)
- **Start:** `/settings/privacy`
- **Steps:**
  1. Request a data export and download it; request a correction; cancel a request.
- **Expect:** Each request shows its status; export downloads only for A.
- **Status:** todo

### N05 Security and account

- **Who:** Renter / buyer (A)
- **Start:** `/settings/security`
- **Steps:**
  1. Change password; review sessions; sign out other sessions. Open /settings/account.
- **Expect:** Other sessions are signed out; account changes confirm first.
- **Status:** todo

### N06 Unknown settings page

- **Who:** Renter / buyer (A)
- **Start:** `/settings/nope`
- **Steps:**
  1. Visit a section that doesn't exist.
- **Expect:** 404, not a crash.
- **Status:** todo

## Admin

Admin account with an authenticator. Use the cases you created above.

### X01 Admin sign-in

- **Who:** Admin
- **Start:** `/admin`
- **Steps:**
  1. Sign in; complete /admin/security/mfa/setup, then the challenge.
- **Expect:** Admin pages need the second factor.
- **Status:** todo

### X02 Non-admin denied

- **Who:** Renter / buyer (A)
- **Start:** `/admin`
- **Steps:**
  1. A opens /admin and /admin/users.
- **Expect:** Refused, with no admin data shown.
- **Status:** todo

### X03 Overview and inbox

- **Who:** Admin
- **Start:** `/admin/inbox`
- **Steps:**
  1. Open the overview and the inbox; open a case.
- **Expect:** Counts match the work waiting.
- **Status:** todo

### X04 Review Specials, Places, Events

- **Who:** Admin
- **Start:** `/admin/offers`
- **Steps:**
  1. Approve and reject items from O02–O06 in /admin/offers and /admin/entries; check /admin/offers/confirmed.
- **Expect:** Outcomes reach the lister and the public feed.
- **Status:** todo

### X05 Listings

- **Who:** Admin
- **Start:** `/admin/listings`
- **Steps:**
  1. Open a listing; restrict it, then restore it.
- **Expect:** Restricted listing leaves public view and returns on restore.
- **Status:** todo

### X06 Users

- **Who:** Admin
- **Start:** `/admin/users`
- **Steps:**
  1. Suspend B, then restore.
- **Expect:** Matches A11.
- **Status:** todo

### X07 Reports

- **Who:** Admin
- **Start:** `/admin/reports`
- **Steps:**
  1. Open the report from S06; add a note; decide it.
- **Expect:** Status and decision are saved and audited.
- **Status:** todo

### X08 Applications, viewings, verifications

- **Who:** Admin
- **Start:** `/admin/applications`
- **Steps:**
  1. Open /admin/applications, /admin/viewings, /admin/verifications; reveal a sensitive document.
- **Expect:** Sensitive access asks for a reason and lands in the audit log.
- **Status:** todo

### X09 Payments desk

- **Who:** Admin
- **Start:** `/admin/payments`
- **Steps:**
  1. Open the deposit from P05; resolve the dispute.
- **Expect:** Decision reaches A and B.
- **Status:** todo

### X10 Privacy requests

- **Who:** Admin
- **Start:** `/admin/privacy-requests`
- **Steps:**
  1. Handle A's request from N04.
- **Expect:** A sees the outcome.
- **Status:** todo

### X11 Trust content

- **Who:** Admin
- **Start:** `/admin/trust`
- **Steps:**
  1. Edit a policy, submit, approve, publish; open /trust and /trust/{slug}.
- **Expect:** New version is public and triggers A09.
- **Status:** todo

### X12 Audit, transparency, operations, admins

- **Who:** Admin
- **Start:** `/admin/audit`
- **Steps:**
  1. Export audit and cases; open transparency, operations, security; promote then revoke an admin; try removing the last owner.
- **Expect:** Exports download; last-owner removal is blocked.
- **Status:** todo

## Public pages and app-wide

Guest and signed in.

### U01 Trust, terms, privacy

- **Who:** Guest
- **Start:** `/trust`
- **Steps:**
  1. Open /trust, a /trust/{slug}, /terms, /privacy.
- **Expect:** All load with current versions.
- **Status:** pass
- **Notes:** /trust, /trust/safety, /terms → /trust/terms and /privacy → /trust/privacy all load (e2e/guest-flows.spec.ts).

### U02 Random URLs

- **Who:** Guest
- **Start:** `/does-not-exist`
- **Steps:**
  1. Visit a few nonsense paths and IDs.
- **Expect:** Friendly 404 with a way home.
- **Status:** fixed: bf68cff
- **Notes:** 404 page works with Back to map, but said “This Pinpoints page”; titles also doubled the brand. Now Pinpoint throughout.

### U03 Dock and navigation

- **Who:** Renter / buyer (A)
- **Start:** `/`
- **Steps:**
  1. Phone: check the five-icon dock, Search on the left, Create on the right, Messages badge. Desktop: floating dock.
- **Expect:** Every icon goes to a real page; badge matches unread messages.
- **Status:** blocked: badge needs a signed-in account
- **Notes:** Six dock items is correct (your call). Every item goes to a real page. The Messages badge needs a signed-in account.

### U04 Back and forward

- **Who:** Renter / buyer (A)
- **Start:** `/`
- **Steps:**
  1. Feed → details → listing → back, back; wizard step → back.
- **Expect:** You return exactly where you were; no blank screens.
- **Status:** pass
- **Notes:** Pin → Specials → Back returns to the same home, Forward goes again (e2e/guest-flows.spec.ts); phone Map → Back returns to the feed (e2e/swipe-feed.spec.ts). Wizard Back needs a signed-in account.
