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
  test(`@db unified login and isolated ${account.role} permissions`, async ({ page }, testInfo) => {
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
    await expect(page.getByRole("navigation", { name: "Điều hướng không gian", exact: true })).toBeVisible();
    await expect(page.getByText(account.role === "user" ? "Người dùng" : account.role === "analyst" ? "Nhân viên (Staff)" : "Quản trị viên (Admin)", { exact: true }).first()).toBeVisible();
    const expected = account.role === "user"
      ? ["/me", "/report", "/precheck", "/lookup", "/alerts"]
      : account.role === "analyst"
        ? ["/analyst", "/analyst/intel", "/analyst/security", "/analyst/security/reports", "/analyst/audit", "/analyst/system"]
        : ["/admin", "/admin#kich-hoat", "/admin#ket-qua"];
    const menu = page.getByRole("navigation", { name: "Điều hướng không gian", exact: true });
    expect(await menu.getByRole("link").evaluateAll(links => links.map(link => link.getAttribute("href")))).toEqual(expected);
    await page.goto("/");
    await expect(page).toHaveURL(new RegExp(`${account.home}import { test, expect } from "@playwright/test";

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
  test(`@db unified login and isolated ${account.role} permissions`, async ({ page }, testInfo) => {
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
    await expect(page.getByRole("navigation", { name: "Điều hướng không gian", exact: true })).toBeVisible();
));
    await page.screenshot({ path: testInfo.outputPath(`mori-${account.role}.png`), fullPage: true });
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

test("Mori login is neutral and supports keyboard and reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Đăng nhập", exact: true })).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText(/nhân viên|analyst|admin|staff|người dùng|vai trò/i);
    await expect(page.getByRole("navigation")).toHaveCount(0);
    await page.getByLabel("Mật khẩu", { exact: true }).fill("sample-only");
    await page.getByRole("button", { name: "Hiện nội dung mật khẩu" }).click();
    await expect(page.getByLabel("Mật khẩu", { exact: true })).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Ẩn nội dung mật khẩu" }).click();
    await expect(page.getByLabel("Mật khẩu", { exact: true })).toHaveAttribute("type", "password");
    await expect(page.getByRole("link", { name: "Gửi báo cáo không cần đăng nhập" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(await page.locator(".mori-thread").evaluate(el => parseFloat(getComputedStyle(el).animationDuration))).toBeLessThan(.01);
  }
});

test("Guest homepage is a story, not a workspace", async ({ page }, testInfo) => {
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({width,height:800});
    await page.goto("/");
    await expect(page.getByRole("heading", {name:"Hai cuộc gọi, cùng một lời dặn"})).toBeVisible();
    await expect(page.getByRole("link", {name:"Đăng nhập", exact:true}).first()).toBeVisible();
    const forbidden = ["/report","/precheck","/lookup","/alerts","/admin","/analyst","/me","/practice","/security-report"];
    const links = await page.getByRole("link").evaluateAll(items => items.map(item => item.getAttribute("href") || ""));
    expect(links.filter(href => forbidden.some(path => href===path || href.startsWith(path+"/")))).toEqual([]);
    await expect(page.getByRole("navigation",{name:"Điều hướng không gian",exact:true})).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
    await page.screenshot({path:testInfo.outputPath(`mori-story-${width}.png`),fullPage:true});
  }
});
