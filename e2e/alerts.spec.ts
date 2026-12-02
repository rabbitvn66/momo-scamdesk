import { test, expect } from "@playwright/test";

test("@mock alerts displays synthetic notice and no personal identifiers", async ({ page }) => {
  await page.goto("/alerts");
  await expect(page.getByText(/Dữ liệu trong bản demo là synthetic/)).toBeVisible();
  await expect(page.getByText(/không công khai thông tin cá nhân/i)).toBeVisible();
});

test("@db alerts shows preconfirmed seed statistics", async ({ page }) => {
  test.skip(!process.env.BASE_URL && process.env.E2E_WITH_DB !== "1", "Requires a seeded Preview or explicit local E2E_WITH_DB=1");
  await page.goto("/alerts");
  await expect(page.getByText(/^(?:[1-9]\d* ca xác nhận|Ít hơn 3 ca)$/).first()).toBeVisible();
});
