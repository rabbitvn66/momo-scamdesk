import { test, expect } from "@playwright/test";

for (const from of ["https://evil.example", "//evil.example"]) {
  test(`@mock login rejects external redirect ${from}`, async ({ page, baseURL }) => {
    await page.route("**/api/auth/login", (route) => route.fulfill({ json: { success: true, role: "analyst", redirectTo: from } }));
    await page.goto(`/login?from=${encodeURIComponent(from)}`);
    await page.getByRole("textbox", { name: /^Email$/ }).fill("analyst@scamdesk.example");
    await page.getByLabel("Mật khẩu").fill("DEMO-PASSWORD");
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await expect(page).toHaveURL(/\/(?:analyst|login)(?:\?|$)/);
    expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
  });
}

test("@db security queue requires analyst", async ({ page }) => {
  test.skip(!process.env.BASE_URL && process.env.E2E_WITH_DB !== "1", "Runs against an explicit Preview or local E2E_WITH_DB=1");
  await page.goto("/analyst/security");
  await expect(page).toHaveURL(/\/login/);
});
