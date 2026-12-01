import { test, expect } from "@playwright/test";

for (const from of ["https://evil.example", "//evil.example"]) {
  test(`@mock login rejects external redirect ${from}`, async ({ page }) => {
    await page.route("**/api/auth/login", (route) => route.fulfill({ json: { ok: true } }));
    await page.goto(`/analyst/login?from=${encodeURIComponent(from)}`);
    await page.getByRole("textbox", { name: /Email công vụ/ }).fill("analyst@scamdesk.example");
    await page.getByLabel("Mật khẩu").fill("DEMO-PASSWORD");
    await page.getByRole("button", { name: "Đăng nhập vào Workspace" }).click();
    await expect(page).toHaveURL(/\/analyst(?:\/login)?(?:\?|$)/);
    expect(new URL(page.url()).origin).toBe(new URL(process.env.BASE_URL ?? "http://localhost:3000").origin);
  });
}

test("@db security queue requires analyst", async ({ page }) => {
  test.skip(process.env.E2E_WITH_DB !== "1", "Requires local DB and analyst credentials");
  await page.goto("/analyst/security");
  await expect(page).toHaveURL(/\/analyst\/login/);
});
