import { test, expect } from "@playwright/test";

for (const from of ["https://evil.example", "//evil.example"]) {
  test(`@mock login rejects external redirect ${from}`, async ({ page, baseURL }) => {
    let externalAttempt = false;
    await page.route(/^https?:\/\/evil\.example(?:\/|$)/i, route => { externalAttempt = true; return route.abort(); });
    await page.route("**/api/auth/login", (route) => route.fulfill({ json: { success: true, role: "analyst", redirectTo: from } }));
    await page.goto(`/login?from=${encodeURIComponent(from)}`);
    await page.getByRole("textbox", { name: /^Email$/ }).fill("analyst@mori.example");
    await page.getByLabel("Mật khẩu", { exact: true }).fill("DEMO-PASSWORD");
    const login = page.waitForResponse(response => new URL(response.url()).pathname === "/api/auth/login" && response.request().method() === "POST");
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    expect((await login).status()).toBe(200);
    // The mock does not set a session: the real middleware sends the sanitized
    // /analyst navigation back to login. Do not pass while still on the initial
    // /login?from=<external> URL, before the redirect has actually occurred.
    const expectedBase = new URL(baseURL!);
    const allowedHosts = ["localhost", "127.0.0.1"].includes(expectedBase.hostname)
      ? ["localhost", "127.0.0.1"] : [expectedBase.hostname];
    await expect(page).toHaveURL(url =>
      url.protocol === expectedBase.protocol && allowedHosts.includes(url.hostname) && url.port === expectedBase.port &&
      (url.pathname === "/analyst" || (url.pathname === "/login" && url.searchParams.get("from") === "/analyst")));
    expect(externalAttempt).toBe(false);
  });
}

test("@db security queue requires analyst", async ({ page }) => {
  test.skip(!process.env.BASE_URL && process.env.E2E_WITH_DB !== "1", "Runs against an explicit Preview or local E2E_WITH_DB=1");
  await page.goto("/analyst/security");
  await expect(page).toHaveURL(/\/login/);
});
