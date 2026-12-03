import { test, expect } from "@playwright/test";

const hasAnalystCredentials = ["ANALYST_DEMO_EMAIL", "ANALYST_DEMO_PASSWORD"].every(
  (name) => Boolean(process.env[name])
);
// Preview already owns DB/model/signing configuration; HTTP tests only need login.
const hasLiveConfig = hasAnalystCredentials && (Boolean(process.env.BASE_URL) || [
  "DATABASE_URL",
  "GEMINI_API_KEY",
  "GEMINI_MODEL",
  "SESSION_SECRET",
].every((name) => Boolean(process.env[name])));

test("P0 backend thật: gửi ca → xác nhận → analyst → liên kết → gói đề nghị", async ({
  page,
  request,
}, testInfo) => {
  test.skip(
    !hasLiveConfig,
    "Cần tài khoản analyst cho Preview hoặc đủ cấu hình DB/Gemini/auth khi chạy local; không thay smoke thật bằng fixture."
  );
  test.setTimeout(240000);
  expect((await request.get("/api/health")).status()).toBe(200);
  await page.goto("/report");
  await expect(page.getByText(/Môi trường thử nghiệm AI/)).toBeVisible();
  await page
    .locator("#report-text")
    .fill(
      "Dữ liệu synthetic DEMO-SMOKE: người tự xưng cán bộ DEMO-POLICE gửi hồ sơ DEMO-WAR-99 tại kiemtra-hoso.example và yêu cầu chuyển 30000000 VND vào DEMO-ACC-0012. Tôi muốn báo cáo yêu cầu đáng ngờ này."
    );
  const created = page.waitForResponse(
    (response) => response.url().endsWith("/api/cases") && response.request().method() === "POST",
    { timeout: 90000 }
  );
  await page.getByRole("button", { name: "Gửi thông tin để AI phân tích" }).click();
  const createdResponse = await created;
  expect(createdResponse.status()).toBe(201);
  const createdData: { id: string; status: string } = await createdResponse.json();
  await expect(page).toHaveURL(new RegExp(`/report/${createdData.id}`));
  await expect(
    page.getByRole("heading", { name: "Thông tin thiệt hại & Thời gian" })
  ).toBeVisible();
  await page.getByLabel("Số tiền thiệt hại (VND)").fill("30000000");
  await page.getByRole("checkbox").check();
  const confirmation = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/cases/${createdData.id}`) &&
      response.request().method() === "PATCH",
    { timeout: 90000 }
  );
  await page.getByRole("button", { name: "Xác nhận thông tin & Gửi phân tích" }).click();
  expect((await confirmation).status()).toBe(200);

  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(process.env.ANALYST_DEMO_EMAIL!);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(process.env.ANALYST_DEMO_PASSWORD!);
  const loginResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/auth/login") && response.request().method() === "POST"
  );
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  expect((await loginResponse).status()).toBe(200);
  await expect(page).toHaveURL(/\/analyst$/);
  await expect(page.getByRole("heading", { name: "Hàng đợi ca", exact: true })).toBeVisible();
  // API hàng đợi chỉ trả 50 ca theo ưu tiên; ca vừa tạo có thể nằm ngoài trang.
  // Mở hồ sơ bằng URL thực, vẫn qua middleware/session và API thật.
  await page.goto(`/analyst/cases/${createdData.id}`);
  await expect(page.getByRole("heading", { name: "Ca có thể liên quan" })).toBeVisible();
  await expect(page.getByTestId("packages-panel")).toBeVisible();
  const drafted = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/cases/${createdData.id}/packages`) &&
      response.request().method() === "POST",
    { timeout: 90000 }
  );
  await page.getByTestId("packages-create-risk_lead").click();
  const draftedResponse = await drafted;
  expect(draftedResponse.status()).toBe(201);
  const packageData: { id: string } = await draftedResponse.json();
  await expect(
    page.getByTestId(`package-${packageData.id}`).getByText("Mẫu minh họa", { exact: true })
  ).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("p0-package.png"), fullPage: true });
  const card = page.getByTestId(`package-${packageData.id}`);
  await card.getByTestId(`package-edit-${packageData.id}`).click();
  await card.getByLabel("Tóm tắt", { exact: true }).fill("Bản nháp đã được chuyên viên rà soát trong bài kiểm thử mô phỏng.");
  await card.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await expect(card.getByText("Bản nháp đã được chuyên viên rà soát trong bài kiểm thử mô phỏng.", { exact: true })).toBeVisible();
  await page.reload();
  await expect(card.getByText("Bản nháp đã được chuyên viên rà soát trong bài kiểm thử mô phỏng.", { exact: true })).toBeVisible();
  const advance = page.getByTestId(`package-advance-${packageData.id}`);
  await advance.click();
  await expect(advance).toHaveText("Xuất nội dung (chưa gửi)");
  await advance.click();
  await expect(page.getByTestId(`package-copy-${packageData.id}`)).toBeVisible();
  await page.goto(`/analyst/audit?actor=analyst&action=export_package&target_id=${encodeURIComponent(packageData.id)}`);
  const packageRef = `GD-${packageData.id.replace(/-/g, "").slice(-8).toUpperCase()}`;
  const auditRow = page.getByTestId("audit-table").getByRole("row").filter({ hasText: packageRef });
  await expect(auditRow).toHaveCount(1);
  await expect(auditRow).toContainText("Gói đề nghị");
  await expect(auditRow).toContainText(/NK-[0-9A-F]{8}/);
  await page.screenshot({ path: testInfo.outputPath("p0-audit.png"), fullPage: true });
});

test("W14 rejects anonymous work access before input validation", async ({ request }) => {
  expect((await request.get("/api/practice")).status()).toBe(401);
  expect((await request.post("/api/practice", { data: { action: "start" } })).status()).toBe(401);
});

test("W15 backend thật: lookup chính xác, có cảnh báo và không lộ dữ liệu ca", async ({
  page,
  request,
}, testInfo) => {
  test.skip(
    !process.env.BASE_URL && (!process.env.DATABASE_URL || !process.env.SESSION_SECRET),
    "Cần URL Preview hoặc DB và cấu hình ký phiên cho server local."
  );
  test.setTimeout(90000);
  await page.goto("/lookup");
  await expect(page.getByTestId("lookup-panel")).toBeVisible();
  await expect(page.getByText(/Không có kết quả ≠ an toàn/)).toBeVisible();
  await page.getByLabel("Định danh", { exact: true }).fill(`DEMO-ACC-UNLISTED-${Date.now()}`);
  await page.getByTestId("lookup-submit").click();
  await expect(page.getByTestId("lookup-result")).toContainText(
    "Không tìm thấy chỉ báo trùng khớp đã xác nhận."
  );
  // Chỉ báo có sẵn trong data/seed/cases.seed.json; không tự bật eligibility.
  await page.getByLabel("Định danh", { exact: true }).fill("DEMO-ACC-0012");
  const matched = page.waitForResponse(
    (response) => response.url().endsWith("/api/lookup") && response.request().method() === "POST"
  );
  await page.getByTestId("lookup-submit").click();
  const response = await matched;
  expect(response.status()).toBe(200);
  const body: Record<string, unknown> = await response.json();
  expect(body.result).toBe("known_confirmed_indicator");
  expect(Object.keys(body).sort()).toEqual(["is_synthetic", "notice", "result"]);
  await expect(page.getByTestId("lookup-result")).toContainText(
    "Có chỉ báo trùng khớp trong danh sách đã xác nhận."
  );
  expect(
    (await request.post("/api/lookup", { data: { identifier: "", type: "account" } })).status()
  ).toBe(400);
  await page.screenshot({ path: testInfo.outputPath("lookup.png"), fullPage: true });
});
