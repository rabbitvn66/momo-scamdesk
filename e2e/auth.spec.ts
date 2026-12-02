test("guest sees only the sign-in action, no role tabs", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Đăng nhập để bắt đầu" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Điều hướng tài khoản" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Quản trị", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Không gian xử lý", exact: true })).toHaveCount(0);
});

import { test, expect } from "@playwright/test";

for (const path of ["/admin", "/analyst", "/analyst/audit", "/me", "/practice", "/analyst/login"]) {
  test(`unauthenticated ${path} returns to the shared login`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
    await expect(page.getByRole("heading", { name: "Đăng nhập", exact: true })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Email", exact: true })).toBeVisible();
  });
}

for (const account of [
  { role: "user", prefix: "USER", home: "/me", denied: ["/admin", "/analyst"], deniedApis: ["/api/admin/drills", "/api/cases", "/api/health/details"] },
  { role: "analyst", prefix: "ANALYST", home: "/analyst", denied: ["/admin", "/me"], deniedApis: ["/api/admin/drills", "/api/me"] },
  { role: "admin", prefix: "ADMIN", home: "/admin", denied: ["/analyst", "/me"], deniedApis: ["/api/cases", "/api/health/details", "/api/me"] },
] as const) {
  test(`@db unified login and isolated ${account.role} permissions`, async ({ page }) => {
    // Real login, multiple page redirects and API denials share this test budget.
    test.setTimeout(120000);
    const email = process.env[`${account.prefix}_DEMO_EMAIL`];
    const password = process.env[`${account.prefix}_DEMO_PASSWORD`];
    test.skip(!email || !password, `Requires configured ${account.role} demo credentials; never replace live login with fixtures.`);
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(email!);
    await page.getByLabel("Mật khẩu", { exact: true }).fill(password!);
    const login = page.waitForResponse((response) => response.url().endsWith("/api/auth/login") && response.request().method() === "POST");
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    expect((await login).status()).toBe(200);
    await expect(page).toHaveURL(new RegExp(`${account.home}$`));
    // Tabs are revealed only after joining, with labels isolated by role.
    if (account.role === "user") {
      await expect(page.getByRole("navigation", { name: "Điều hướng tài khoản" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Tổng quan", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Kiểm tra chuyển tiền", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Quản trị", exact: true })).toHaveCount(0);
    } else if (account.role === "analyst") {
      await expect(page.getByRole("navigation", { name: "Điều hướng nhân viên", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Trung tâm vận hành" })).toBeVisible();
      await expect(page.getByText("Quản trị viên", { exact: true })).toHaveCount(0);
    } else {
      await expect(page.getByText("Quản trị viên", { exact: true })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Điều hướng nhân viên", exact: true })).toHaveCount(0);
    }
    const cookies = await page.context().cookies();
    const session = cookies.find((cookie) => cookie.name === "scamdesk_session");
    expect(session?.httpOnly).toBe(true);
    for (const path of account.denied) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`${account.home}$`));
    }
    for (const path of account.deniedApis) {
      expect((await page.request.get(path)).status()).toBe(401);
    }
  });
}
