import { test, expect } from "@playwright/test";

test("@mock alerts displays synthetic notice and no personal identifiers", async ({ page }) => {
  await page.goto("/alerts");
  await expect(page.getByText(/Dữ liệu trong bản demo là synthetic/)).toBeVisible();
  await expect(page.getByText(/không công khai thông tin cá nhân/)).toBeVisible();
});

test("@db alerts shows preconfirmed seed statistics", async ({ page }) => {
  test.skip(process.env.E2E_WITH_DB !== "1", "Requires seeded local DB and explicit E2E_WITH_DB=1");
  await page.goto("/alerts");
  await expect(page.getByText("Số ca đã xác nhận:").first()).toBeVisible();
});
