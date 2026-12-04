import { expect, test, type Page, type Request } from "@playwright/test";

/**
 * Guest flows from docs/user-flow-test-plan-20261202.md that only read data.
 * The browser's listing calls are faked, so these run against a build with no backend.
 * The feed flows need the server started with SWIPE_FEED=on.
 */

type Home = { id: string; title: string; latitude: number; longitude: number; sale?: boolean };

const RENT: Home[] = [
  { id: "guest-a", title: "Garden cottage", latitude: -26.19, longitude: 28.03 },
  { id: "guest-b", title: "City loft", latitude: -26.21, longitude: 28.06 },
];
const SALE: Home[] = [
  { id: "guest-s", title: "Family house", latitude: -26.2, longitude: 28.05, sale: true },
];

const card = (home: Home) => ({
  id: home.id, title: home.title, area: "Parkhurst", price: home.sale ? 1_850_000 : 9500,
  latitude: home.latitude, longitude: home.longitude, bedrooms: 2, bathrooms: 1, parkingCount: 0,
  propertyType: "apartment", listingType: home.sale ? "sale" : "rent", imageUrls: [], availabilityDate: null,
  created_at: "2026-11-01T08:00:00.000Z",
});

const detail = (home: Home) => ({
  ...card(home), address: "4 Oak Avenue, Parkhurst", listing_type: home.sale ? "sale" : "rent",
  property_type: "apartment", parking_type: "none", parking_count: 0, electricity_type: "prepaid",
  water_availability: "municipal", lease_duration: "12_months", availability_date: "2026-12-01",
  metadata: null, images: [], deposit_amount: 9500, admin_fee: 0,
});

type Listings = (url: URL) => Home[] | "offline";

/** Fakes the map style and listing calls. `listings` decides what each search returns. */
async function fakeBackend(page: Page, listings: Listings = (url) => (url.searchParams.get("mode") === "buy" ? SALE : RENT)) {
  const searches: URL[] = [];
  await page.route("https://api.maptiler.com/**", (route) => route.request().url().includes("style.json")
    ? route.fulfill({ json: { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#eaf1ed" } }] } })
    : route.fulfill({ status: 404, body: "" }));
  await page.route("**/api/favorites**", (route) => route.fulfill({ json: { ok: true, data: { authenticated: false, favorites: [] } } }));
  await page.route("**/api/listings**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname !== "/api/listings") {
      const home = [...RENT, ...SALE].find((candidate) => url.pathname.endsWith(`/${candidate.id}`));
      await (home
        ? route.fulfill({ json: { ok: true, data: detail(home) } })
        : route.fulfill({ status: 404, json: { ok: false, error: { code: "not_found", message: "Listing not found." } } }));
      return;
    }
    searches.push(url);
    const result = listings(url);
    if (result === "offline") return route.abort("internetdisconnected");
    await route.fulfill({ json: { ok: true, data: { listings: result.map(card) }, requestId: "guest-flows" } });
  });
  return searches;
}

const feedOn = process.env.SWIPE_FEED === "on";
const feed = (page: Page) => page.locator('[data-slot="swipe-feed"]:visible');
const currentCard = (page: Page) => feed(page).getByRole("article");
const isListingSearch = (request: Request) => new URL(request.url()).pathname === "/api/listings";

test.describe("explore homes", () => {
  test.skip(!feedOn, "Start the server with SWIPE_FEED=on to run the feed flows.");
  // Phones open on the map; these flows check the feed, so they ask for it with `view=feed`.

  test("D02 switching Rent and Buy keeps the filters and switches the prices", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "Rent and Buy sit in the feed toolbar on desktop.");
    await fakeBackend(page);
    await page.goto("/?beds=2");
    await expect(currentCard(page)).toBeVisible({ timeout: 30_000 });
    await expect(currentCard(page)).toContainText("/month");

    const market = feed(page).getByRole("group", { name: "Listing market" });
    const buySearch = page.waitForRequest((request) => isListingSearch(request) && new URL(request.url()).searchParams.get("mode") === "buy");
    await market.getByRole("button", { name: "Buy" }).click();
    expect(new URL((await buySearch).url()).searchParams.get("beds")).toBe("2");
    await expect(page).toHaveURL(/mode=buy/);
    await expect(page).toHaveURL(/beds=2/);
    await expect(currentCard(page)).toHaveAccessibleName("Family house");
    await expect(currentCard(page)).not.toContainText("/month");

    await market.getByRole("button", { name: "Rent" }).click();
    await expect(page).not.toHaveURL(/mode=buy/);
    await expect(page).toHaveURL(/beds=2/);
    await expect(currentCard(page)).toContainText("/month");
  });

  test("D06 filters live in the address, survive a reload and clear in one tap", async ({ page }) => {
    // Anything with a price cap finds nothing, so the empty state offers the fix.
    const searches = await fakeBackend(page, (url) => (url.searchParams.has("maxPrice") ? [] : RENT));
    await page.goto("/?maxPrice=1&beds=2&view=feed");
    await expect(page.getByRole("heading", { name: "No listings match your filters" }).filter({ visible: true })).toBeVisible({ timeout: 30_000 });
    expect(searches.at(-1)?.searchParams.get("maxPrice")).toBe("1");
    expect(searches.at(-1)?.searchParams.get("beds")).toBe("2");

    await page.reload();
    await expect(page.getByRole("heading", { name: "No listings match your filters" }).filter({ visible: true })).toBeVisible({ timeout: 30_000 });
    await expect(page).toHaveURL(/maxPrice=1/);

    await page.getByRole("button", { name: "Clear filters", exact: true }).filter({ visible: true }).click();
    await expect(currentCard(page)).toBeVisible();
    await expect(page).not.toHaveURL(/maxPrice|beds=/);
    expect(searches.at(-1)?.searchParams.has("maxPrice")).toBe(false);
  });

  test("D07 details show the facts, a drawn location map and a way back to the card", async ({ page }) => {
    const tiles: string[] = [];
    await fakeBackend(page);
    // A drawn tile, so the map preview is not blank.
    await page.route("https://api.maptiler.com/maps/**/256/**", (route) => {
      tiles.push(route.request().url());
      return route.fulfill({ contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
    });
    await page.goto("/?view=feed");
    await expect(currentCard(page)).toBeVisible({ timeout: 30_000 });
    const id = await currentCard(page).getAttribute("data-listing-id");

    await currentCard(page).getByRole("button", { name: "Details" }).click();
    const location = currentCard(page).getByRole("region", { name: "Location" });
    await expect(location).toContainText("4 Oak Avenue, Parkhurst");
    await expect(currentCard(page).getByRole("heading", { name: "Due before move-in" })).toBeVisible();
    await expect.poll(() => tiles.length).toBeGreaterThan(0);
    await expect(location.locator("img").first()).toHaveJSProperty("complete", true);
    expect(await location.locator("img").first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

    // Back to the top of the same card.
    await currentCard(page).evaluate((card) => card.scrollTo({ top: 0 }));
    await expect(currentCard(page)).toHaveAttribute("data-listing-id", id!);
    await expect(currentCard(page).getByRole("button", { name: "Details" })).toBeInViewport();
  });

  test("D03 searching a suburb moves the feed there and names it", async ({ page }) => {
    const searches = await fakeBackend(page);
    const rondebosch = {
      id: "6f1e2d3c-4b5a-4987-8765-43210fedcba9", providerId: "e2e-rondebosch", label: "Rondebosch",
      secondaryLabel: "Cape Town, Western Cape", fullAddress: "Rondebosch, Cape Town, Western Cape",
      center: { lat: -33.9625, lng: 18.4747 }, bounds: { west: 18.455, south: -33.975, east: 18.495, north: -33.95 },
    };
    await page.route("**/api/discovery/places**", (route) => {
      const url = new URL(route.request().url());
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const places = url.pathname === "/api/discovery/places" && q && "rondebosch".startsWith(q) ? [rondebosch] : [];
      return route.fulfill({ json: { data: { places, recentPlaces: [] } } });
    });
    await page.goto("/?view=feed");
    await expect(currentCard(page)).toBeVisible({ timeout: 30_000 });

    await page.getByRole("button", { name: /^Location:/ }).click();
    await page.getByRole("combobox", { name: "Search South African locations" }).filter({ visible: true }).fill("Rondeb");
    await page.getByRole("option", { name: /Rondebosch/ }).filter({ visible: true }).first().click();

    await expect(page.getByRole("button", { name: /^Location: .*Rondebosch/ })).toBeVisible();
    await expect.poll(() => {
      const box = searches.at(-1)?.searchParams.get("bbox")?.split(",").map(Number);
      return box ? Math.abs((box[1]! + box[3]!) / 2 - rondebosch.center.lat) < 0.05 && Math.abs((box[0]! + box[2]!) / 2 - rondebosch.center.lng) < 0.05 : false;
    }).toBe(true);
    await expect(currentCard(page)).toBeVisible();
  });

  test("D10 a failed search says so and Try again recovers", async ({ page }) => {
    let offline = true;
    await fakeBackend(page, () => (offline ? "offline" : RENT));
    await page.goto("/?view=feed");
    await expect(page.getByRole("alert").filter({ hasText: "Listings couldn't load" }).filter({ visible: true })).toBeVisible({ timeout: 30_000 });
    const retry = page.getByRole("button", { name: "Try again" }).filter({ visible: true });
    await expect(retry).toBeVisible({ timeout: 30_000 });

    offline = false;
    await retry.click();
    await expect(currentCard(page)).toBeVisible();
  });

  test("D11 arrow keys decide on the feed, but not while typing a search", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "The search box sits in the desktop header.");
    await fakeBackend(page);
    await page.goto("/");
    await expect(currentCard(page)).toBeVisible({ timeout: 30_000 });
    const first = await currentCard(page).getAttribute("data-listing-id");

    const search = page.getByRole("combobox", { name: "Search listings" });
    await search.fill("loft");
    await search.press("ArrowLeft");
    await search.press("ArrowRight");
    await expect(currentCard(page)).toHaveAttribute("data-listing-id", first!);
    await expect(search).toHaveValue("loft");

    await search.blur();
    await page.keyboard.press("ArrowLeft");
    await expect(currentCard(page)).not.toHaveAttribute("data-listing-id", first!);
  });
});

test.describe("back and forward", () => {
  test.skip(!feedOn, "Start the server with SWIPE_FEED=on to run the feed flows.");

  test("U04 Back from another page returns to the same home, and Forward goes again", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "Pins sit beside the feed on desktop.");
    await fakeBackend(page);
    await page.route("**/api/saved-specials**", (route) => route.fulfill({ json: { authenticated: false, targets: [] } }));
    await page.route("**/api/discovery/viewport**", (route) => route.fulfill({ status: 503, json: { ok: false } }));
    await page.goto("/");
    await expect(currentCard(page)).toBeVisible({ timeout: 30_000 });

    await page.getByRole("button", { name: /^City loft - / }).click();
    await expect(currentCard(page)).toHaveAccessibleName("City loft");
    await expect(page).toHaveURL(/listingId=guest-b/);

    await page.getByRole("navigation", { name: "Discovery categories" }).getByRole("link", { name: "Specials" }).click();
    await expect(page).toHaveURL(/\/offers/);

    await page.goBack();
    await expect(page).toHaveURL(/listingId=guest-b/);
    await expect(currentCard(page)).toHaveAccessibleName("City loft");

    await page.goForward();
    await expect(page).toHaveURL(/\/offers/);
    await expect(page.getByRole("region", { name: "Map" }).first()).toBeVisible();
  });
});

test.describe("explore specials", () => {
  test.skip(!feedOn, "Start the server with SWIPE_FEED=on to run the feed flows.");

  test("S01 switching between homes and Specials, Places and Events keeps the area", async ({ page }) => {
    const homeSearches = await fakeBackend(page);
    const specialSearches: URL[] = [];
    await page.route("**/api/saved-specials**", (route) => route.fulfill({ json: { authenticated: false, targets: [] } }));
    await page.route("**/api/discovery/viewport**", (route) => {
      const url = new URL(route.request().url());
      specialSearches.push(url);
      const [west, south, east, north] = url.searchParams.get("bbox")!.split(",").map(Number);
      return route.fulfill({ json: { category: url.searchParams.get("category"), items: [], totalCount: 0, bounds: { west, south, east, north }, serverNow: new Date().toISOString() } });
    });
    const centre = (url: URL | undefined, key: string): [number, number] => {
      const [west = NaN, south = NaN, east = NaN, north = NaN] = url!.searchParams.get(key)!.split(",").map(Number);
      return [(west + east) / 2, (south + north) / 2];
    };

    await page.goto("/?view=feed");
    await expect(currentCard(page)).toBeVisible({ timeout: 30_000 });
    const [lng, lat] = centre(homeSearches.at(-1), "bbox");

    await page.getByRole("navigation", { name: "Discovery categories" }).getByRole("link", { name: "Specials" }).click();
    await expect(page).toHaveURL(/\/offers/);
    await expect.poll(() => specialSearches.at(-1)?.searchParams.get("category")).toBe("shopping");
    const [shopLng, shopLat] = centre(specialSearches.at(-1), "bbox");
    expect(Math.abs(shopLng - lng)).toBeLessThan(0.01);
    expect(Math.abs(shopLat - lat)).toBeLessThan(0.01);
    await expect(page.getByRole("region", { name: "Map" }).first()).toBeVisible();

    for (const [name, category] of [["Places", "tourism"], ["Events", "event"]] as const) {
      // Places and Events sit in the Filters panel while the feed covers the results.
      const types = page.getByRole("navigation", { name: "Special type" }).filter({ visible: true });
      if (!(await types.isVisible())) await page.getByRole("button", { name: /^Filters/ }).click();
      await types.getByRole("link", { name }).click();
      await expect.poll(() => specialSearches.at(-1)?.searchParams.get("category")).toBe(category);
      const [kindLng, kindLat] = centre(specialSearches.at(-1), "bbox");
      expect(Math.abs(kindLng - lng)).toBeLessThan(0.01);
      expect(Math.abs(kindLat - lat)).toBeLessThan(0.01);
    }

    const before = homeSearches.length;
    await page.getByRole("navigation", { name: "Discovery categories" }).getByRole("link", { name: "Property" }).click();
    await expect.poll(() => homeSearches.length).toBeGreaterThan(before);
    const [backLng, backLat] = centre(homeSearches.at(-1), "bbox");
    expect(Math.abs(backLng - lng)).toBeLessThan(0.01);
    expect(Math.abs(backLat - lat)).toBeLessThan(0.01);
  });

  test("S01 a failed Specials search says so and Try again searches again", async ({ page }) => {
    let searches = 0;
    await fakeBackend(page);
    await page.route("**/api/saved-specials**", (route) => route.fulfill({ json: { authenticated: false, targets: [] } }));
    await page.route("**/api/discovery/viewport**", (route) => {
      searches += 1;
      return route.fulfill({ status: 503, json: { ok: false, error: { code: "unavailable", message: "Unavailable" } } });
    });
    await page.goto("/offers");
    const failure = page.getByRole("alert").filter({ hasText: /couldn't load/ }).filter({ visible: true });
    await expect(failure).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/in this area yet/).filter({ visible: true })).toHaveCount(0);

    const before = searches;
    await failure.getByRole("button", { name: "Try again" }).click();
    await expect.poll(() => searches).toBeGreaterThan(before);
  });
});

test.describe("links and pages anyone can open", () => {
  test("D12 old links land on their current pages", async ({ request }) => {
    const cases: Array<[string, RegExp]> = [
      ["/listings", /^(https?:\/\/[^/]+)?\/$/],
      ["/listings?mode=buy", /^(https?:\/\/[^/]+)?\/\?mode=buy$/],
      ["/journey", /\/applications\?view=progress$/],
      ["/login", /\/auth$/],
      ["/signup", /\/auth$/],
      ["/register", /\/auth$/],
      ["/dashboard", /\/auth\?redirect=%2Fdashboard$/],
      ["/viewings/anything/live", /\/auth\?redirect=%2Fviewings%2Fanything%2Flive$/],
    ];
    for (const [path, target] of cases) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect([307, 308], `${path} returned ${response.status()}`).toContain(response.status());
      expect(response.headers().location, path).toMatch(target);
    }
  });

  test("D12 an old live-tour link lands on the map", async ({ page }) => {
    await page.goto("/live-tours/anything");
    await expect(page).toHaveURL(/\/$/);
  });

  test("U01 trust, terms and privacy pages load", async ({ page }) => {
    for (const path of ["/trust", "/trust/safety", "/terms", "/privacy"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible();
    }
    await expect(page).toHaveURL(/\/trust\/privacy$/);
  });

  test("U02 unknown pages get a friendly 404 with a way home", async ({ page }) => {
    for (const path of ["/does-not-exist", "/trust/not-a-page", "/neighborhoods/not-a-real-place", "/specials/not-a-uuid"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Page not found" }), path).toBeVisible();
      await expect(page.getByText("This Pinpoint page is not available."), path).toBeVisible();
      await expect(page.getByRole("link", { name: "Back to map" }), path).toHaveAttribute("href", "/");
    }
    const response = await page.goto("/does-not-exist");
    expect(response?.status()).toBe(404);
  });

  test("S04 a mistyped offer link explains itself and points to Specials", async ({ page }) => {
    await page.goto("/offers/not-a-uuid");
    await expect(page.getByRole("heading", { name: "This offer link doesn't work" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Explore specials" })).toBeVisible();
  });
});
