import { expect, test } from "@playwright/test";

test("public discovery loads with security headers", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.ok()).toBe(true);
  const contentSecurityPolicy = response?.headers()["content-security-policy"];
  expect(contentSecurityPolicy).toContain("default-src 'self'");
  expect(contentSecurityPolicy).toContain("https://api.maptiler.com");
  expect(contentSecurityPolicy).toContain("https://fonts.gstatic.com");
  expect(contentSecurityPolicy).toContain("worker-src 'self' blob:");
  expect(contentSecurityPolicy).not.toContain("jit.si");
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("region", { name: "Map", exact: true })).toBeVisible({ timeout: 20_000 });
});

test("public listings API uses production response envelope", async ({ request }) => {
  const response = await request.get("/api/listings?bbox=18.0,-34.5,19.0,-33.5");
  expect(response.status()).toBeLessThan(500);

  if (response.ok()) {
    const body = await response.json();
    expect(body).toMatchObject({ ok: true });
    expect(body.data).toHaveProperty("listings");
    expect(body).toHaveProperty("requestId");
  }
});

test("signed document URL requires authentication", async ({ request }) => {
  const response = await request.get("/api/documents/00000000-0000-0000-0000-000000000000/signed-url");
  expect(response.status()).toBe(401);
  const body = await response.json();
  expect(body).toMatchObject({ ok: false, error: { code: "unauthorized" } });
});

test("admin workspace rejects non-admin sessions and preserves the return path", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/auth\?redirect=%2Fadmin/);
  await expect(page.locator('input[name="redirect"]').first()).toHaveValue("/admin");
});

test("sensitive admin reveals require an authenticated AAL2 admin", async ({ request }) => {
  const response = await request.get("/api/admin/sensitive/documents/00000000-0000-0000-0000-000000000000?caseId=00000000-0000-0000-0000-000000000001", { maxRedirects: 0 });
  expect([302, 303, 307, 308]).toContain(response.status());
  expect(response.headers().location).toContain("/auth?redirect=");
});

test("CUJ-1 renter application journey preserves the protected return path", async ({ page }) => {
  await page.goto("/applications");

  await expect(page).toHaveURL(/\/auth\?redirect=%2Fapplications/);
  await expect(page.getByRole("heading", { name: "Continue to Pinpoint" })).toBeVisible();
  await expect(page.locator('input[name="redirect"]').first()).toHaveValue("/applications");
  await expect(page.locator("form").getByRole("button", { name: "Sign in" })).toBeVisible();
});

test("CUJ-2 landlord listing journey preserves the dashboard return path", async ({ page }) => {
  await page.goto("/dashboard/listings/new");

  await expect(page).toHaveURL(/\/auth\?redirect=%2Fdashboard%2Flistings%2Fnew/);
  await expect(page.getByRole("heading", { name: "Continue to Pinpoint" })).toBeVisible();
  await expect(page.locator('input[name="redirect"]').first()).toHaveValue("/dashboard/listings/new");
});

test("CUJ-3 auth resilience rejects unsafe redirects and surfaces callback errors", async ({ page }) => {
  await page.goto("/auth?error=callback&redirect=https%3A%2F%2Fevil.example%2Fdashboard");

  await expect(page.getByText("Sign-in didn’t finish. Please try again.")).toBeVisible();
  await expect(page.locator('input[name="redirect"]').first()).toHaveValue("/");
  await expect(page.getByRole("link", { name: "Forgot your password?" })).toHaveAttribute("href", "/auth/forgot-password");
});

test("CUJ-4 phone discovery opens on the feed without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const response = await page.goto("/");

  expect(response?.ok()).toBe(true);
  await expect(page.getByRole("main")).toBeVisible();
  // On a phone the feed is the page; the map sits behind it until Map is chosen.
  await expect(page.getByRole("region", { name: "Listing feed" })).toBeVisible({ timeout: 20_000 });
  const dockSearch = page.getByRole("navigation", { name: "Primary mobile navigation" }).getByRole("button", { name: "Search" });
  await expect(dockSearch).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  const filterBox = await page.getByRole("button", { name: /^Filters/ }).boundingBox();
  expect(filterBox?.width ?? 0).toBeGreaterThanOrEqual(44);
  expect(filterBox?.height ?? 0).toBeGreaterThanOrEqual(44);
});

test("new renter guidance is contextual, transient, and dismissible", async ({ page }, testInfo) => {
  await page.goto("/?welcome=renter");

  if (testInfo.project.name === "mobile-chrome") {
    await page.getByRole("button", { name: "Expand listings sheet" }).click();
  }

  const welcomeHeading = page.getByText("Start a focused shortlist").filter({ visible: true });
  const dismissButton = page.getByRole("button", { name: "Dismiss getting started tip" }).filter({ visible: true });

  await expect(welcomeHeading).toBeVisible();
  await expect(page).not.toHaveURL(/welcome=renter/);
  await dismissButton.click();
  await expect(welcomeHeading).not.toBeVisible();
});
