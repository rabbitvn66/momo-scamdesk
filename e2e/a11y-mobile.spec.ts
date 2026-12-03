import { expect, test } from "@playwright/test";
import { addLocalAnalystSession } from "./analyst-session";

const routes = ["/", "/report", "/report/DEMO-mobile", "/alerts", "/precheck", "/lookup", "/practice", "/login", "/analyst/login"];

for (const width of [375, 768, 1280]) {
  test(`@mock public pages at ${width}px: headings, labels, targets and overflow`, async ({ page }, testInfo) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width, height: 740 });
    for (const path of routes) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("lang", "vi");
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), path).toBe(true);
      const fields = page.locator('input:visible:not([tabindex="-1"]), textarea:visible, select:visible');
      for (const field of await fields.all()) await expect(field).toHaveAccessibleName(/.+/);
      for (const button of await page.getByRole("main").getByRole("button").all()) {
        if (await button.isVisible()) expect((await button.boundingBox())!.height, path).toBeGreaterThanOrEqual(44);
      }
      if (["/", "/login", "/lookup", "/precheck", "/report"].includes(path)) {
        await page.screenshot({ path: testInfo.outputPath(`${path.slice(1)}-${width}.png`), fullPage: true });
      }
    }
  });
}

test("@mock keyboard crosses lookup form and exposes visible focus", async ({ page }) => {
  await page.goto("/lookup");
  const select = page.getByLabel("Loại định danh");
  await select.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Định danh", { exact: true })).toBeFocused();
  await page.keyboard.type("DEMO-ACC-046");
  await page.keyboard.press("Tab");
  const button = page.getByRole("button", { name: "Tra cứu", exact: true });
  await expect(button).toBeFocused();
  expect(await button.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe("none");
});

test("@mock security honeypot is outside the accessible form", async ({ page, baseURL }) => {
  test.skip(Boolean(process.env.BASE_URL), "Local Analyst UI fixture only.");
  await addLocalAnalystSession(page.context(), baseURL!);
  await page.goto("/security-report");
  const honeypot = page.locator("#sec-website");
  await expect(honeypot).toHaveAttribute("tabindex", "-1");
  await expect(honeypot.locator("..")).toHaveAttribute("aria-hidden", "true");
});

test("@mock report network failure stays idle after the progress timer", async ({ page }) => {
  await page.route("**/api/cases", (route) => route.abort("internetdisconnected"));
  await page.goto("/report");
  await page.getByLabel("Nội dung").fill("Báo cáo synthetic DEMO-ACC-046");
  await page.getByRole("button", { name: "Gửi thông tin để AI phân tích" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toContainText("Không thể kết nối");
  await page.waitForTimeout(1500);
  await expect(page.getByRole("button", { name: "Gửi thông tin để AI phân tích" })).toBeEnabled();
});

test("@mock reporter degraded review supports labeled manual input on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => sessionStorage.setItem("case:DEMO-mobile", "DEMO-token"));
  await page.route("**/api/cases/DEMO-mobile", (route) => route.fulfill({ json: { review: {
    summary: null, status: "degraded", entities: [], needs_confirmation_fields: [],
    degraded: true, notices: ["AI tạm thời không đọc được, bạn có thể nhập tay"],
  } } }));
  await page.goto("/report/DEMO-mobile");
  await page.getByRole("button", { name: "Thêm định danh" }).click();
  await page.getByLabel("Giá trị định danh").fill("DEMO-ACC-046");
  await page.getByLabel("Số tiền thiệt hại (VND)").fill("100000");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("health và trang hệ thống backend thật (opt-in)", async ({ page }, testInfo) => {
  test.skip((!process.env.BASE_URL && process.env.E2E_WITH_DB !== "1") ||
    !process.env.ANALYST_DEMO_EMAIL || !process.env.ANALYST_DEMO_PASSWORD,
    "Cần tài khoản analyst và BASE_URL Preview hoặc E2E_WITH_DB=1 để kiểm tra vận hành thật.");
  test.setTimeout(90000);
  const health = await page.request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(Object.keys(await health.json()).sort()).toEqual(["checked_at", "status"]);
  expect(health.headers()["cache-control"]).toContain("no-store");
  expect((await page.request.get("/api/health/details")).status()).toBe(401);
  const login = await page.request.post("/api/auth/login", { data: {
    email: process.env.ANALYST_DEMO_EMAIL, password: process.env.ANALYST_DEMO_PASSWORD,
  } });
  expect(login.status()).toBe(200);
  const details = await page.request.get("/api/health/details");
  expect(details.status()).toBe(200);
  const body: { checks: Array<{ code: string; ok: boolean }> } = await details.json();
  expect(body.checks.find((check) => check.code === "DB_CONNECTION")?.ok).toBe(true);
  console.info("Health checks chưa đạt:", body.checks.filter((check) => !check.ok).map((check) => check.code));
  await page.goto("/analyst/system");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hệ thống");
  await expect(page.getByText("Đạt: Kết nối cơ sở dữ liệu", { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("analyst-system.png"), fullPage: true });
});
