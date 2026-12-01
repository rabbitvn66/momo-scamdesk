import { test, expect } from "@playwright/test";

const hasLiveConfig = [
  "DATABASE_URL",
  "GEMINI_API_KEY",
  "GEMINI_MODEL",
  "SESSION_SECRET",
  "ANALYST_DEMO_EMAIL",
  "ANALYST_DEMO_PASSWORD",
].every((name) => Boolean(process.env[name]));

test("P0 backend thật: gửi ca → xác nhận → analyst → liên kết → gói đề nghị", async ({
  page,
  request,
}, testInfo) => {
  test.skip(
    !hasLiveConfig,
    "Thiếu cấu hình DB/Gemini/auth; không thay thế smoke thật bằng fixture."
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

  await page.goto("/analyst/login");
  await page.getByLabel("Email công vụ (Demo)").fill(process.env.ANALYST_DEMO_EMAIL!);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(process.env.ANALYST_DEMO_PASSWORD!);
  await page.getByRole("button", { name: "Đăng nhập vào Workspace" }).click();
  await expect(page).toHaveURL(/\/analyst$/);
  const caseLink = page.getByRole("link", { name: `#${createdData.id.slice(0, 8)}`, exact: true });
  await expect(caseLink).toBeVisible();
  await caseLink.click();
  await expect(page.getByRole("heading", { name: "Ca có thể liên quan" })).toBeVisible();
  await expect(page.getByTestId("packages-panel")).toBeVisible();
  const drafted = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/cases/${createdData.id}/packages`) &&
      response.request().method() === "POST",
    { timeout: 90000 }
  );
  await page.getByTestId("packages-create-risk_lead").click();
  expect((await drafted).status()).toBe(201);
  await expect(
    page.getByText("ILLUSTRATIVE — mẫu minh họa chưa được tổ chức nào xác minh", { exact: true })
  ).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("p0-package.png"), fullPage: true });
});

test("W14 backend thật: giới hạn lượt, không lộ nhãn trước lựa chọn, reveal và rubric", async ({
  page,
}, testInfo) => {
  test.skip(
    Boolean(process.env.BASE_URL) && !process.env.SESSION_SECRET,
    "Môi trường ngoài chưa có cấu hình ký phiên."
  );
  test.setTimeout(90000);
  await page.goto("/practice");
  await expect(page.getByText(/mô phỏng|synthetic|giả lập/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mở phiên", exact: true })).toBeDisabled();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Mở phiên", exact: true }).click();
  await expect(page.getByTestId("practice-turn")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("practice-before-reveal.png"), fullPage: true });
  for (const choice of ["verify_channel", "pause", "report"]) {
    await expect(page.getByTestId("practice-turn")).toBeVisible();
    await expect(page.getByText(/mô phỏng|synthetic|giả lập/i)).toHaveCount(0);
    await page.getByTestId(`practice-choice-${choice}`).click();
  }
  await expect(page.getByTestId("practice-reveal")).toBeVisible({ timeout: 60000 });
  await expect(page.getByTestId("practice-score")).toHaveText("Điểm theo rubric: 100/100");
  await expect(page.getByTestId("practice-turn")).toHaveCount(0);
  await expect(page.locator("input[type=password], input[type=email], textarea")).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("practice-reveal.png"), fullPage: true });
});

test("W14 từ chối phiên giả và dữ liệu ngoài lựa chọn", async ({ request }) => {
  expect(
    (
      await request.post("/api/practice", {
        data: { action: "start", program_notice_acknowledged: false },
      })
    ).status()
  ).toBe(400);
  expect(
    (
      await request.post("/api/practice", { data: { message: "DEMO không phải lựa chọn hợp lệ" } })
    ).status()
  ).toBe(400);
  expect(
    (
      await request.post("/api/practice", {
        data: { action: "choose", token: "DEMO-forged-token", choice: "verify_channel" },
      })
    ).status()
  ).toBe(400);
});
