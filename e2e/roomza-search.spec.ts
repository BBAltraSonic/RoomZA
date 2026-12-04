import { expect, test, type Page } from "@playwright/test";

/**
 * Search in the discovery header: it commits only on Search or a suggestion, keeps the rest of
 * the address, and clears only what it owns. Listing calls are faked in the browser.
 */

function listing(id: string, title: string, area: string) {
  return {
    id, title, area, price: 9500, latitude: -26.2, longitude: 28.04, bedrooms: 2, bathrooms: 1,
    parkingCount: 0, propertyType: "apartment", imageUrls: [], availabilityDate: null,
    created_at: "2026-07-01T08:00:00.000Z",
  };
}

type Answer = { listings: ReturnType<typeof listing>[] } | { status: number } | Promise<{ listings: ReturnType<typeof listing>[] }>;

/** Fakes search and details. Returns the q of every search, in order. */
async function fakeListings(page: Page, answer: (q: string) => Answer) {
  const queries: string[] = [];
  const known = new Map<string, ReturnType<typeof listing>>();
  await page.route("https://api.maptiler.com/**", (route) => route.request().url().includes("style.json")
    ? route.fulfill({ json: { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#eaf1ed" } }] } })
    : route.fulfill({ status: 404, body: "" }));
  await page.route("**/api/favorites**", (route) => route.fulfill({ json: { ok: true, data: { authenticated: false, favorites: [] } } }));
  await page.route("**/api/listings**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname !== "/api/listings") {
      const home = known.get(url.pathname.split("/").pop() ?? "");
      await (home
        ? route.fulfill({ json: { ok: true, data: { ...home, address: `1 Main Road, ${home.area}`, listing_type: "rent", property_type: "apartment", parking_type: "none", parking_count: 0, lease_duration: "12_months", availability_date: null, metadata: null, images: [], deposit_amount: 9500, admin_fee: 0 } } })
        : route.fulfill({ status: 404, json: { ok: false, error: { code: "not_found", message: "Listing not found." } } }));
      return;
    }
    const q = url.searchParams.get("q") ?? "";
    queries.push(q);
    const result = await answer(q);
    if ("status" in result) {
      await route.fulfill({ status: result.status, json: { ok: false, error: { code: "server_error", message: "Unable to load listings." }, requestId: "search-error" } });
      return;
    }
    for (const home of result.listings) known.set(home.id, home);
    await route.fulfill({ json: { ok: true, data: { listings: result.listings }, requestId: "search" } });
  });
  return queries;
}

const card = (page: Page) => page.locator('[data-slot="swipe-feed"]:visible').getByRole("article");

/** On a phone the search box sits behind the dock's Search button. */
async function searchBox(page: Page, phone: boolean) {
  if (phone) await page.getByRole("navigation", { name: "Primary mobile navigation" }).getByRole("button", { name: "Search" }).click();
  return page.getByRole("combobox", { name: "Search listings" }).filter({ visible: true });
}

test("search commits only on Search, keeps the rest of the address, and says when it fails", async ({ page }, testInfo) => {
  const phone = testInfo.project.name === "mobile-chrome";
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const queries = await fakeListings(page, (q) => q === "Braam Studio"
    ? gate.then(() => ({ listings: [] }))
    : q === "Server Error" ? { status: 500 } : { listings: [listing("baseline", "Baseline Loft", "Sea Point")] });
  await page.clock.install();
  await page.clock.resume();

  // Phones open on the map; this checks the feed, so ask for it.
  await page.goto("/?q=Old&placeId=stale-place&beds=2&foo=keep&view=feed");
  await expect(card(page)).toHaveAccessibleName("Baseline Loft", { timeout: 30_000 });

  const input = await searchBox(page, phone);
  await input.fill("  Braam   Studio  ");
  // Long past any typing debounce: nothing is sent until Search.
  await page.clock.fastForward(5_000);
  expect(queries).not.toContain("Braam Studio");
  await expect(page).toHaveURL(/q=Old/);

  const submit = page.getByRole("search").filter({ visible: true }).getByRole("button", { name: "Search", exact: true });
  const box = await submit.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(phone ? 44 : 24);
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(phone ? 44 : 24);
  await submit.click();

  await expect(page).toHaveURL(/q=Braam\+Studio/);
  await expect(page).not.toHaveURL(/placeId=/);
  await expect(page).toHaveURL(/beds=2/);
  await expect(page).toHaveURL(/foo=keep/);

  release?.();
  await expect(page.getByRole("heading", { name: "No listings match “Braam Studio”" }).filter({ visible: true })).toBeVisible();

  await input.fill("Server Error");
  await submit.click();
  await expect(page.getByRole("alert").filter({ hasText: "Listings couldn't load" }).filter({ visible: true })).toBeVisible();
});

test("clearing a prefilled search drops only q and placeId, once", async ({ page }, testInfo) => {
  const phone = testInfo.project.name === "mobile-chrome";
  const queries = await fakeListings(page, () => ({ listings: [listing("cape-town", "Cape Town Loft", "Cape Town")] }));
  await page.clock.install();
  await page.clock.resume();

  await page.goto("/?q=Cape+Town&placeId=cape-town-place&mode=buy&quick=furnished&beds=2&foo=keep");
  const input = await searchBox(page, phone);
  await expect(input).toHaveValue("Cape Town", { timeout: 30_000 });

  const before = queries.length;
  await page.getByRole("search").filter({ visible: true }).getByRole("button", { name: "Clear search" }).click();

  await expect(input).toHaveValue("");
  await expect(page).not.toHaveURL(/(?:\?|&)q=/);
  await expect(page).not.toHaveURL(/placeId=/);
  for (const kept of [/mode=buy/, /quick=furnished/, /beds=2/, /foo=keep/]) await expect(page).toHaveURL(kept);
  await expect.poll(() => queries.length).toBeGreaterThan(before);

  // One new search for the cleared state, not a stream of them.
  const after = queries.length;
  await page.clock.fastForward(5_000);
  expect(queries).toHaveLength(after);
});

test("desktop URL history replaces an uncommitted draft with the navigated prefill", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "Desktop-only history regression.");
  await fakeListings(page, () => ({ listings: [listing("history", "History Loft", "Braamfontein")] }));

  await page.goto("/?q=First&placeId=first-place&foo=keep");
  const input = page.getByRole("combobox", { name: "Search listings" });
  await expect(input).toHaveValue("First");
  await input.fill("Uncommitted draft");

  await page.evaluate(() => {
    window.history.pushState({}, "", "/?q=Second&placeId=second-place&foo=keep");
  });
  await expect(input).toHaveValue("Second");

  await page.goBack();
  await expect(input).toHaveValue("First");

  await page.goForward();
  await expect(input).toHaveValue("Second");
});
