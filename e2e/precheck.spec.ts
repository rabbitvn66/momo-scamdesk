import { test, expect } from "@playwright/test";
import { fillPrecheck, precheckResponse } from "./helpers";

test("@mock precheck high requires second confirmation and defangs URL", async ({ page }) => {
  await page.route("**/api/precheck", (route) => route.fulfill({ json: precheckResponse("high") }));
  await page.goto("/precheck");
  await expect(page.getByText(/MÔ PHỎNG —/)).toBeVisible();
  await fillPrecheck(page);
  await expect(page.getByText(/Rủi ro cao/)).toBeVisible();
  await expect(page.getByText("demo[.]example")).toBeVisible();
  await expect(page.locator("a", { hasText: "demo[.]example" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Tiếp tục (mô phỏng)", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: /Tôi hiểu rủi ro/ }).click();
  await expect(page.getByText(/Xác nhận lần hai:/)).toBeVisible();
  await expect(page.getByText(/chuyển tiền thành công/i)).toHaveCount(0);
});

test("@mock precheck medium has countdown", async ({ page }) => {
  await page.route("**/api/precheck", (route) => route.fulfill({ json: precheckResponse("medium") }));
  await page.goto("/precheck");
  await fillPrecheck(page);
  await expect(page.getByRole("button", { name: /Tiếp tục \(mô phỏng\) sau/ })).toBeDisabled();
});

test("@mock precheck handles 429", async ({ page }) => {
  await page.route("**/api/precheck", (route) => route.fulfill({ status: 429, json: { error: { message: "Vui lòng thử lại sau." } } }));
  await page.goto("/precheck");
  await fillPrecheck(page);
  await expect(page.getByRole("alert").filter({ hasText: "Vui lòng thử lại sau." })).toBeVisible();
});

test("@db precheck confirmed seed is high", async ({ page }) => {
  test.skip(!process.env.BASE_URL && process.env.E2E_WITH_DB !== "1", "Requires a seeded Preview or explicit local E2E_WITH_DB=1");
  await page.goto("/precheck");
  await page.locator("#recipient").fill("DEMO-ACC-0701");
  await page.locator("#amount_vnd").fill("1000000");
  await page.getByRole("button", { name: "Kiểm tra rủi ro (mô phỏng)" }).click();
  await expect(page.getByText(/Rủi ro cao/)).toBeVisible();
});
