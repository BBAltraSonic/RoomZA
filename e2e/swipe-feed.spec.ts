import { expect, test, type Page } from "@playwright/test";

/**
 * Swipe feed flows (.kiro/specs/swipe-feed, task 13). The feed is the only explore view. The feed is behind
 * SWIPE_FEED, so these run only when the server under test was started with
 * SWIPE_FEED=on, or SWIPE_FEED=preview (then every URL carries ?feed=1).
 */
const mode = process.env.SWIPE_FEED;
test.skip(mode !== "on" && mode !== "preview", "Start the server with SWIPE_FEED=on or preview to run the feed flows.");
const preview = mode === "preview";

const homes = [
  home("feed-a", "Garden cottage", -26.19, 28.03),
  home("feed-b", "City loft", -26.21, 28.06),
  home("feed-c", "Beach flat", -26.23, 28.04),
];
const GONE_ID = "00000000-0000-4000-8000-00000000dead";

function home(id: string, title: string, latitude: number, longitude: number) {
  return {
    id, title, area: "Parkhurst", price: 9500, latitude, longitude, bedrooms: 1, bathrooms: 1,
    parkingCount: 0, propertyType: "apartment", imageUrls: [], availabilityDate: null, created_at: "2026-11-01T08:00:00.000Z",
  };
}

function detail(id: string) {
  const listing = homes.find((candidate) => candidate.id === id)!;
  return {
    id, title: listing.title, address: "4 Oak Avenue, Parkhurst", price: listing.price, listing_type: "rent",
    latitude: listing.latitude, longitude: listing.longitude, bedrooms: 1, bathrooms: 1, property_type: "apartment",
    parking_type: "none", parking_count: 0, electricity_type: "prepaid", water_availability: "municipal",
    lease_duration: "12_months", availability_date: "2026-12-01", created_at: listing.created_at,
    metadata: null, images: [], deposit_amount: 9500, admin_fee: 0,
  };
}

const mapMode = process.env.SWIPE_FEED_MAP;
const feedMapOn = mapMode === "on" || mapMode === "preview";

function withFlag(path: string) {
  const flags = [preview ? "feed=1" : null, mapMode === "preview" ? "feedmap=1" : null].filter(Boolean);
  if (!flags.length) return path;
  return `${path}${path.includes("?") ? "&" : "?"}${flags.join("&")}`;
}

async function installRoutes(page: Page) {
  // A blank style: the map loads and reports its bounds without real tiles.
  await page.route("https://api.maptiler.com/**", async (route) => {
    if (route.request().url().includes("style.json")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#eaf1ed" } }] }),
      });
      return;
    }
    await route.fulfill({ status: 404, body: "" });
  });
  await page.route("**/api/favorites**", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ ok: true, data: { authenticated: false, favorites: [] } }),
  }));
  await page.route("**/api/listings**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/listings") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: { listings: homes }, requestId: "swipe-feed" }) });
      return;
    }
    const id = decodeURIComponent(url.pathname.split("/").pop() ?? "");
    if (!homes.some((candidate) => candidate.id === id)) {
      await route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "not_found", message: "Listing not found." } }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: detail(id) }) });
  });
}

const feed = (page: Page) => page.locator('[data-slot="swipe-feed"]:visible');
// The card behind the current one is hidden from assistive tech, so this finds only the current card.
const currentCard = (page: Page) => feed(page).getByRole("article");
// Phone and desktop sort results differently, so flows follow whichever card is current.
const currentId = async (page: Page) => (await currentCard(page).getAttribute("data-listing-id"))!;
const titleOf = (id: string) => homes.find((candidate) => candidate.id === id)!.title;

test("phone: the feed is the page; pass, undo, save as a guest and read details", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chrome", "Phone flow.");
  await installRoutes(page);
  // Phones open on the map when it is on; ask for the feed by name.
  await page.goto(withFlag("/?view=feed"));

  await expect(feed(page).getByText("1 / 3")).toBeVisible({ timeout: 30_000 });
  const first = await currentId(page);
  await expect(currentCard(page)).toHaveAccessibleName(titleOf(first));

  await currentCard(page).getByRole("button", { name: "Pass" }).click();
  await expect(currentCard(page)).not.toHaveAttribute("data-listing-id", first);
  const second = await currentId(page);
  await expect(page).toHaveURL(new RegExp(`listingId=${second}`));
  expect(await page.evaluate(() => window.sessionStorage.getItem("pinpoint.feed.passed.v1"))).toContain(first);

  await currentCard(page).getByRole("button", { name: "Undo" }).click();
  await expect(currentCard(page)).toHaveAttribute("data-listing-id", first);

  // A guest's save stays on this device; it never sends them to sign in.
  await currentCard(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved on this device")).toBeVisible();
  await expect(currentCard(page)).not.toHaveAttribute("data-listing-id", first);
  expect(page.url()).not.toContain("/auth");
  expect(await page.evaluate(() => window.localStorage.getItem("pinpoint.feed.guest-saves.v1"))).toContain(first);

  await currentCard(page).getByRole("button", { name: "Details" }).click();
  await expect(currentCard(page).getByRole("group", { name: "Property actions" })).toBeVisible();

  // No way back to the old map and list. On a phone Rent/Buy and Sort live in the Filters panel, which rises over the feed.
  await expect(feed(page).getByRole("button", { name: "Map", exact: true })).toHaveCount(0);
  await expect(feed(page).locator('[data-slot="feed-toolbar"]')).toHaveCount(0);
  await page.getByRole("button", { name: /Filters/ }).click();
  const panel = page.locator('[data-slot="discovery-feed-panel"]');
  await expect(panel.getByRole("group", { name: "Listing market" })).toBeVisible();
  await expect(panel.getByRole("combobox", { name: "Sort listings" })).toBeVisible();
  await panel.getByRole("button", { name: "Buy", exact: true }).click();
  await expect(page).toHaveURL(/mode=buy/);
  await expect(feed(page)).toBeVisible();
});

test("desktop: the feed opens in the left panel beside the map, a pin opens its listing, keys decide, and the passed pin dims", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "Desktop flow.");
  await installRoutes(page);
  // Phones open on the map when it is on; ask for the feed by name.
  await page.goto(withFlag("/?view=feed"));

  await expect(feed(page).getByText("1 / 3")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".maplibregl-map")).toBeVisible();
  // The feed takes the list's place in the left panel; nothing floats over the map, and there is no way back to the list.
  await expect(page.locator('[data-slot="discovery-rail-detail"] [data-slot="swipe-feed"]')).toBeVisible();
  await expect(page.locator('[data-slot="desktop-floating-details"]')).toHaveCount(0);
  await expect(feed(page).getByRole("button", { name: "List", exact: true })).toHaveCount(0);
  await expect(feed(page).locator('[data-slot="feed-toolbar"]').getByRole("group", { name: "Listing market" })).toBeVisible();

  await page.getByRole("button", { name: /^City loft - / }).click();
  await expect(currentCard(page)).toHaveAccessibleName("City loft");
  await expect(page).toHaveURL(/listingId=feed-b/);

  await page.keyboard.press("ArrowLeft");
  await expect(currentCard(page)).toHaveAccessibleName("Beach flat");
  await expect(page.getByRole("button", { name: /^City loft - .*, passed/ })).toHaveAttribute("data-passed", "true");

  await page.keyboard.press("z");
  await expect(currentCard(page)).toHaveAccessibleName("City loft");

  // M and Escape no longer leave the feed.
  await page.keyboard.press("m");
  await page.keyboard.press("Escape");
  await expect(currentCard(page)).toHaveAccessibleName("City loft");
});

test("desktop: the map follows the feed, numbers what's next, and a numbered pin opens in the feed", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "Desktop flow.");
  test.skip(!feedMapOn, "Start the server with SWIPE_FEED_MAP=on or preview to run the map-beside-the-feed flow.");
  await installRoutes(page);
  await page.goto(withFlag("/"));

  await expect(feed(page).getByText("1 / 3")).toBeVisible({ timeout: 30_000 });
  const pinFor = (id: string) => page.getByRole("button", { name: new RegExp(`^${titleOf(id)} - `) });
  const nextPin = (place: number) => page.getByRole("button", { name: new RegExp(`, up next ${place}$`) });

  const first = await currentId(page);
  await expect(pinFor(first)).toHaveAccessibleName(/, on screen in the feed$/);
  await expect(pinFor(first).locator('[data-slot="feed-pin-on-screen"]')).toHaveText("On screen");
  await expect(nextPin(1)).toHaveCount(1);
  await expect(nextPin(2)).toHaveCount(1);
  await expect(nextPin(1).locator('[data-slot="feed-pin-next"]')).toHaveText("1");

  // Passing moves "On screen" to the next card and renumbers the rest.
  const upNext = (await nextPin(1).getAttribute("aria-label"))!.split(" - ")[0]!;
  await page.keyboard.press("ArrowLeft");
  await expect(currentCard(page)).toHaveAccessibleName(upNext);
  await expect(page.getByRole("button", { name: new RegExp(`^${upNext} - .*, on screen in the feed$`) })).toBeVisible();
  await expect(pinFor(first)).toHaveAccessibleName(/, passed$/);
  await expect(nextPin(1)).toHaveCount(1);
  await expect(nextPin(2)).toHaveCount(0);

  // A numbered pin opens that home in the feed.
  const last = (await nextPin(1).getAttribute("aria-label"))!.split(" - ")[0]!;
  await nextPin(1).click();
  await expect(currentCard(page)).toHaveAccessibleName(last);

  // The key can be put away and brought back.
  const key = page.getByRole("region", { name: "Map key" });
  await expect(key).toBeVisible();
  await key.getByRole("button", { name: "Hide map key" }).click();
  await expect(key).toHaveCount(0);
  await page.getByRole("button", { name: "Map key", exact: true }).click();
  await expect(key).toBeVisible();
});

test("phone: discovery opens on the map with the quick filters and the feed's cards in a row; Open in feed, and Back returns to the map", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chrome", "Phone flow.");
  test.skip(!feedMapOn, "Start the server with SWIPE_FEED_MAP=on or preview to run the map view flow.");
  await installRoutes(page);
  await page.goto(withFlag("/"));

  // The map is home: the switch says so, the address names it, and the feed's cards sit in a row over it.
  const views = page.getByRole("group", { name: "View" });
  await expect(views.getByRole("button", { name: "Map" })).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/view=map/);
  await expect(feed(page)).toHaveCount(0);
  const row = page.getByRole("list", { name: "Homes on the map" });
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("3 homes in this area")).toBeVisible();
  // The categories, Filters and the quick filters keep the feed's look over the map.
  await expect(page.getByRole("button", { name: /Filters/ })).toBeVisible();
  await expect(page.getByRole("list", { name: "Quick filters" })).toBeVisible();

  // A swipe chooses a card: the count, the pin and the address follow, and the map stays.
  await row.evaluate((list) => list.scrollBy({ left: list.clientWidth, behavior: "instant" }));
  await expect(page.getByText("2 of 3 homes in this area")).toBeVisible();
  const chosen = await row.locator('li[aria-current="true"]').getAttribute("data-row-id");
  await expect(page).toHaveURL(new RegExp(`listingId=${chosen}`));
  await expect(page).toHaveURL(/view=map/);
  await expect(page.getByRole("button", { name: new RegExp(`^${titleOf(chosen!)} - .*, on screen in the feed$`) })).toBeAttached();

  // Open in feed: one card at a time, on the one chosen.
  await row.locator('li[aria-current="true"]').getByRole("button", { name: "Open in feed" }).click();
  await expect(page).toHaveURL(/view=feed/);
  await expect(currentCard(page)).toHaveAccessibleName(titleOf(chosen!));
  await expect(views.getByRole("button", { name: "Feed" })).toHaveAttribute("aria-pressed", "true");

  // Back from the feed returns to the map, on the same card.
  await page.goBack();
  await expect(page).toHaveURL(/view=map/);
  await expect(page.getByText("2 of 3 homes in this area")).toBeVisible();
});

test("phone: a link to one listing opens the feed on it", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chrome", "Phone flow.");
  test.skip(!feedMapOn, "Start the server with SWIPE_FEED_MAP=on or preview to run the map view flow.");
  await installRoutes(page);
  await page.goto(withFlag("/"));
  const row = page.getByRole("list", { name: "Homes on the map" });
  await expect(row).toBeVisible({ timeout: 30_000 });
  const last = await row.locator("li[data-row-id]").last().getAttribute("data-row-id");

  await page.goto(withFlag(`/?listingId=${last}`));
  await expect(currentCard(page)).toHaveAccessibleName(titleOf(last!), { timeout: 30_000 });
  await expect(page.getByRole("group", { name: "View" }).getByRole("button", { name: "Feed" })).toHaveAttribute("aria-pressed", "true");
});

test("a dead listing link says so and carries on with the area", async ({ page }) => {
  await installRoutes(page);
  await page.goto(withFlag(`/listing/${GONE_ID}`));

  await expect(page.getByText("That listing is no longer available.")).toBeVisible({ timeout: 30_000 });
  await expect(feed(page).getByText("1 / 3")).toBeVisible();
  await expect(currentCard(page)).toHaveAccessibleName(titleOf(await currentId(page)));
  await expect(page).toHaveTitle(/Listing Unavailable/);
});
