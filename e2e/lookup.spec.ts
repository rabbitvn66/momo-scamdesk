import { expect, test } from "@playwright/test";

test("@mock lookup announces and focuses a result without exposing case data", async ({ page }) => {
  await page.route("**/api/lookup", (route) => route.fulfill({ json: {
    result: "no_confirmed_match", notice: "Không có kết quả không đồng nghĩa an toàn.", is_synthetic: true,
  } }));
  await page.goto("/lookup");
  await expect(page.getByRole("link", { name: "Gửi cảnh báo lừa đảo" })).toHaveAttribute("href", "/report");
  await expect(page.getByRole("link", { name: "Kiểm tra chuyển tiền" })).toHaveCount(0);
  await page.getByLabel("Định danh", { exact: true }).fill("DEMO-ACC-046");
  await page.getByRole("button", { name: "Tra cứu", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Không tìm thấy");
  await expect(page.getByRole("status")).toBeFocused();
});

test("@mock lookup handles Retry-After, broken JSON and network loss", async ({ page }) => {
  let attempt = 0;
  await page.route("**/api/lookup", async (route) => {
    attempt += 1;
    if (attempt === 1) return route.fulfill({ status: 429, headers: { "Retry-After": "45" }, json: { error: { code: "rate_limited", message: "Vui lòng thử lại sau." } } });
    if (attempt === 2) return route.fulfill({ status: 200, body: "broken-json" });
    return route.abort("internetdisconnected");
  });
  await page.goto("/lookup");
  await page.getByLabel("Định danh", { exact: true }).fill("DEMO-ACC-046");
  const submit = page.getByRole("button", { name: "Tra cứu", exact: true });
  await submit.click();
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toContainText("45 giây");
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toBeFocused();
  await submit.click();
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toContainText("Phản hồi không hợp lệ");
  await submit.click();
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toContainText("Không thể kết nối");
  await expect(submit).toBeEnabled();
});

test("lookup backend thật (opt-in)", async ({ request }) => {
  test.skip(!process.env.BASE_URL && process.env.E2E_WITH_DB !== "1", "Đặt BASE_URL cho Preview hoặc E2E_WITH_DB=1 để chạy với DB local thật.");
  const response = await request.post("/api/lookup", { data: { type: "account", identifier: "DEMO-ACC-046-UNKNOWN" } });
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body).not.toHaveProperty("case_id");
  expect(body).not.toHaveProperty("identifier");
});
