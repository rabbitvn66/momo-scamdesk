import { expect, test, type BrowserContext } from "@playwright/test";
import postgres from "postgres";
import { createSessionToken, SESSION_COOKIE_NAME } from "../src/lib/auth/token";
import { DEFENSE_FIXTURES } from "../src/lib/defense-lab/fixtures";
import { isDefenseTestDatabase, assertDefenseTestDatabase } from "./defense-lab-isolation";

const isolated = isDefenseTestDatabase();
if (process.env.E2E_WITH_DB === "1") assertDefenseTestDatabase();
async function signIn(context: BrowserContext, role: "user" | "analyst" | "admin") {
  await context.addCookies([{ name: SESSION_COOKIE_NAME, value: await createSessionToken({ role, userId: `DEMO-lab-${role}` }),
    url: "http://localhost:3036", httpOnly: true, sameSite: "Lax" }]);
}

test("@mock Admin Lab has accessible empty/error states and no automatic AI", async ({ page, context }) => {
  await signIn(context, "admin");
  let posts = 0;
  await page.route("**/api/admin/defense-lab", async route => {
    if (route.request().method() === "POST") { posts += 1; return route.fulfill({ status: 503, json: { error: { code: "db_unavailable", message: "Phòng kiểm thử chưa sẵn sàng." } } }); }
    return route.fulfill({ json: { fixtures: DEFENSE_FIXTURES, runs: [], proposals: [] } });
  });
  await page.goto("/admin/defense-lab");
  await expect(page.getByRole("heading", { name: "Phòng kiểm thử phòng vệ", exact: true })).toBeVisible();
  await expect(page.getByText("Chưa có lần chạy phù hợp.")).toBeVisible();
  expect(posts).toBe(0);
  await page.getByRole("combobox", { name: "Nhóm kịch bản", exact: true }).selectOption("authority");
  await page.getByRole("button", { name: "Chạy DEMO-LAB-001", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Phòng kiểm thử chưa sẵn sàng." })).toBeFocused();
  expect(posts).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("non-admin roles cannot open Lab or call its APIs", async ({ page, context }) => {
  for (const role of ["user", "analyst"] as const) {
    await context.clearCookies(); await signIn(context, role);
    await page.goto("/admin/defense-lab");
    await expect(page).not.toHaveURL(/\/admin\/defense-lab/);
    expect((await page.request.get("/api/admin/defense-lab")).status()).toBe(401);
    expect((await page.request.post("/api/admin/defense-lab", { data: { mode: "rules", fixture_ids: ["DEMO-LAB-001"] } })).status()).toBe(401);
  }
});

test("@db genuine rule engine, Purple Team review, comparison and isolation", async ({ page, context }, testInfo) => {
  test.skip(!isolated, "Cần PostgreSQL test cô lập; không ghi DB dùng chung hoặc Production.");
  test.setTimeout(240000);
  assertDefenseTestDatabase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  async function businessCounts() {
    return sql`select (select count(*) from cases)::int as cases, (select count(*) from entities where lookup_eligible = true)::int as eligible, (select count(*) from security_alerts)::int as alerts, (select count(*) from security_reports)::int as reports, (select count(*) from advisories)::int as advisories`;
  }
  try {
    const before = await businessCounts();
    await signIn(context, "admin");
    await page.goto("/admin/defense-lab");
    await expect(page.getByRole("button", { name: "Chạy toàn bộ bằng luật", exact: true })).toBeEnabled();
    await page.getByRole("button", { name: "Chạy DEMO-LAB-003", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "1/1 tình huống đã có kết quả." })).toBeVisible();
    const baselineId = await page.getByRole("combobox", { name: "Lần chạy đang xem", exact: true }).inputValue();
    await page.getByRole("button", { name: "Chi tiết DEMO-LAB-003", exact: true }).click();
    await expect(page.getByRole("region", { name: "Chi tiết kiểm thử" })).toContainText("FN: Bỏ sót");
    await page.getByLabel("Giả thuyết nguyên nhân (chưa xác minh)", { exact: true }).fill("DEMO: mô tả danh xưng ngoài tập từ khóa có thể chưa tạo tín hiệu.");
    await page.getByLabel("Đề xuất cải tiến cần người rà soát", { exact: true }).fill("Rà soát thêm tín hiệu ngữ nghĩa trên tập phát triển; giữ fixture regression cố định.");
    await page.getByRole("button", { name: "Ghi nhận đề xuất", exact: true }).click();
    const proposal = page.getByRole("article").filter({ hasText: "DEMO-LAB-003" });
    await proposal.getByLabel("Ghi chú rà soát", { exact: true }).fill("Đã rà soát bằng chứng và giữ nhãn kỳ vọng.");
    await proposal.getByRole("button", { name: "Lưu rà soát DEMO-LAB-003", exact: true }).click();
    await expect(proposal.getByRole("heading")).toContainText("Đã rà soát");
    await proposal.getByLabel("Ghi chú rà soát", { exact: true }).fill("Chấp nhận đề xuất nghiên cứu; chưa thay đổi production.");
    await proposal.getByRole("button", { name: "Lưu rà soát DEMO-LAB-003", exact: true }).click();
    await expect(proposal.getByRole("heading")).toContainText("Chấp nhận đề xuất");
    // A second actual run still misses this case. Never manufacture an improvement or verified state.
    await page.getByRole("button", { name: "Chạy DEMO-LAB-003", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "1/1 tình huống đã có kết quả." })).toBeVisible();
    const retestId = await page.getByRole("combobox", { name: "Lần chạy đang xem", exact: true }).inputValue();
    expect(retestId).not.toBe(baselineId);
    await proposal.getByLabel("Ghi chú rà soát", { exact: true }).fill("Thử kiểm chứng nhưng retest thực tế vẫn chưa đạt.");
    await proposal.getByRole("combobox", { name: "Lần kiểm thử lại làm bằng chứng", exact: true }).selectOption(retestId);
    await proposal.getByRole("button", { name: "Lưu rà soát DEMO-LAB-003", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Cần retest mới" })).toBeVisible();
    await page.getByRole("combobox", { name: "Lần chạy gốc", exact: true }).selectOption(baselineId);
    await page.getByRole("combobox", { name: "Lần chạy mới", exact: true }).selectOption(retestId);
    await expect(page.getByRole("status").filter({ hasText: "Kết quả kém hơn:" })).toContainText("Không đổi: 1");
    await page.getByRole("button", { name: "Chạy toàn bộ bằng luật", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "36/36 tình huống đã có kết quả." })).toBeVisible({ timeout: 90000 });
    await page.getByRole("combobox", { name: "Kết quả", exact: true }).selectOption("FN");
    await expect(page.getByRole("button", { name: "Chạy DEMO-LAB-003", exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("defense-lab-desktop.png"), fullPage: true });
    await page.getByRole("region", { name: "Tổng quan kết quả" }).screenshot({ path: testInfo.outputPath("defense-summary-desktop.png") });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("defense-lab-mobile.png"), fullPage: true });
    await page.getByRole("region", { name: "Tổng quan kết quả" }).screenshot({ path: testInfo.outputPath("defense-summary-mobile.png") });
    await page.getByRole("combobox", { name: "Chế độ đánh giá", exact: true }).selectOption("ai");
    await page.getByRole("button", { name: "Chạy DEMO-LAB-003", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "1/1 tình huống đã có kết quả." })).toBeVisible();
    const aiRunId = await page.getByRole("combobox", { name: "Lần chạy đang xem", exact: true }).inputValue();
    const aiSnapshot = await (await page.request.get("/api/admin/defense-lab")).json();
    const aiRun = aiSnapshot.runs.find((run: { id: string }) => run.id === aiRunId);
    expect(aiRun.results[0]).toMatchObject({ status: "degraded", ai_status: "fallback", ai_reason: "no_api_key", classification: "inconclusive" });
    expect(await businessCounts()).toEqual(before);
    const [audit] = await sql`select document from defense_proposals where run_id = ${baselineId}`;
    expect(audit.document.status).toBe("accepted");
    expect(audit.document.history.map((entry: { action: string }) => entry.action)).toEqual(["open", "reviewed", "accepted"]);
    expect(audit.document.history.every((entry: Record<string, unknown>) => !("note" in entry))).toBe(true);
    // Verify server-side caps using unexecuted selections, without spending AI quota.
    for (let count = 0; count < 3; count += 1) {
      expect((await page.request.post("/api/admin/defense-lab", { data: { mode: "ai", fixture_ids: ["DEMO-LAB-001"] } })).status()).toBe(200);
    }
    const aiLimited = await page.request.post("/api/admin/defense-lab", { data: { mode: "ai", fixture_ids: ["DEMO-LAB-001"] } });
    expect(aiLimited.status()).toBe(429);
    expect(aiLimited.headers()["retry-after"]).toBeTruthy();
    for (let count = 0; count < 3; count += 1) {
      expect((await page.request.post("/api/admin/defense-lab", { data: { mode: "rules", fixture_ids: ["DEMO-LAB-001"] } })).status()).toBe(200);
    }
    expect((await page.request.post("/api/admin/defense-lab", { data: { mode: "rules", fixture_ids: ["DEMO-LAB-001"] } })).status()).toBe(429);
    expect(await businessCounts()).toEqual(before);
  } finally { await sql.end({ timeout: 0 }); }
});
