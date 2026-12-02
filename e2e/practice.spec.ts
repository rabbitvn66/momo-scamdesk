import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { SignJWT } from "jose";

const assignmentId = "11111111-1111-4111-8111-111111111111";
const correctLabels = ["Xác minh qua kênh nội bộ đã biết", "Dừng lại và kiểm tra yêu cầu", "Báo qua kênh an toàn chính thức"];
const active = (turn: number) => ({
  finished: false, token: `signed-session-${turn}`, turn: turn + 1, max_turns: 3,
  sender: "Bộ phận Hỗ trợ CNTT", message: "Yêu cầu YC-20418 cần phản hồi. Vui lòng giữ trao đổi trong cuộc hội thoại này.",
  choices: [{ id: ["verify_channel", "pause", "report"][turn], label: correctLabels[turn] }, { id: ["follow_sender", "rush", "ignore"][turn], label: "Tiếp tục theo người nhắn" }],
});
const reveal = {
  finished: true, is_synthetic: true, scenario_version: "staff_helpdesk.v1", rubric_version: "staff_rubric.v1",
  score: 100, results: ["Xác minh qua kênh độc lập", "Dừng trước áp lực", "Báo cáo đúng kênh"].map(criterion => ({ criterion, passed: true, explanation: "Đã chọn hành động an toàn phù hợp." })),
  feedback: "Bạn đã chọn kiểm tra qua kênh độc lập.", feedback_source: "template", prompt_version: "training-feedback.v1",
};

async function localSession(context: BrowserContext, role: "admin" | "analyst", baseURL: string) {
  test.skip(Boolean(process.env.BASE_URL), "Fixture chỉ chạy trên server local; Preview dùng đăng nhập thật ở test riêng.");
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Local e2e server must share its ephemeral signing key with workers.");
  const token = await new SignJWT({ role, userId: `${role}-fixture` }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(secret));
  await context.addCookies([{ name: "scamdesk_session", value: token, url: baseURL, httpOnly: true, sameSite: "Lax" }]);
}

async function assertBlind(page: Page) {
  await expect(page.getByTestId("work-message")).toBeVisible();
  const surface = await page.evaluate(() => ({
    text: document.body.innerText,
    title: document.title,
    attributes: Array.from(document.querySelectorAll("[aria-label], [class], [data-testid]")).flatMap(el => [el.getAttribute("aria-label"), el.getAttribute("class"), el.getAttribute("data-testid")]).join(" "),
  }));
  expect(`${surface.text} ${surface.title} ${surface.attributes}`).not.toMatch(/mô phỏng|diễn tập|luyện tập|synthetic|\bDEMO\b|practice|training|drill/iu);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test("@mock admin activates; analyst gets a work notice; only completion reveals the result on mobile", async ({ browser, baseURL }, testInfo) => {
  test.setTimeout(120000);
  const adminContext = await browser.newContext({ baseURL });
  const analystContext = await browser.newContext({ baseURL, viewport: { width: 360, height: 740 } });
  try {
    await localSession(adminContext, "admin", baseURL!);
    await localSession(analystContext, "analyst", baseURL!);
    let status: "pending" | "in_progress" | "completed" | null = null;
    let turns = 0;
    await adminContext.route("**/api/admin/drills", route => {
      if (route.request().method() === "POST") { status = "pending"; return route.fulfill({ status: 201, json: { id: assignmentId } }); }
      return route.fulfill({ json: { assignments: status ? [{ id: assignmentId, scenario_version: "staff_helpdesk.v1", status, created_at: "2026-12-02T04:00:00Z", started_at: status !== "pending" ? "2026-12-02T04:01:00Z" : null, completed_at: status === "completed" ? "2026-12-02T04:02:00Z" : null, result: status === "completed" ? reveal : null, is_synthetic: true }] : [], events: [] } });
    });
    await analystContext.route("**/api/practice", route => {
      if (route.request().method() === "GET") return route.fulfill({ json: { assignment: status && status !== "completed" ? { id: assignmentId } : null } });
      const body: { action: string; assignmentId?: string } = route.request().postDataJSON();
      if (body.action === "start") { expect(body.assignmentId).toBe(assignmentId); status = "in_progress"; }
      if (body.action === "choose") turns++;
      if (turns >= 3) status = "completed";
      return route.fulfill({ json: turns < 3 ? active(turns) : reveal });
    });
    await adminContext.route(`**/api/admin/drills/${assignmentId}`, route => route.fulfill({ json: { id: assignmentId, scenario_version: "staff_helpdesk.v1", status, created_at: "2026-12-02T04:00:00Z", started_at: "2026-12-02T04:01:00Z", completed_at: "2026-12-02T04:02:00Z", result: reveal, is_synthetic: true } }));
    const admin = await adminContext.newPage();
    const analyst = await analystContext.newPage();
    await admin.goto("/admin");
    await admin.getByRole("navigation", { name: "Điều hướng không gian", exact: true }).getByRole("link", { name: "Quản lý diễn tập", exact: true }).click();
    await expect(admin).toHaveURL(/\/admin\/drills$/);
    await expect(admin.getByText("Chưa có đợt diễn tập.", { exact: false })).toBeVisible();
    await admin.getByRole("button", { name: "Kích hoạt diễn tập", exact: true }).click();
    await expect(admin.getByText("Chờ bắt đầu", { exact: false })).toBeVisible();
    await analyst.goto("/analyst");
    await expect(analyst.getByRole("link", { name: "Mở yêu cầu", exact: true })).toBeVisible({ timeout: 25000 });
    await analyst.getByRole("link", { name: "Mở yêu cầu", exact: true }).click();
    await assertBlind(analyst);
    await analyst.screenshot({ path: testInfo.outputPath("work-before-reveal-mobile.png"), fullPage: true });
    for (const label of correctLabels) {
      await assertBlind(analyst);
      await expect(analyst.getByTestId("work-message")).toBeFocused();
      await analyst.getByRole("button", { name: label, exact: true }).click();
    }
    await expect(analyst.getByRole("heading", { name: "Đây là bài diễn tập an toàn nội bộ" })).toBeVisible();
    await expect(analyst.getByTestId("work-result")).toContainText("100/100");
    await expect(analyst.getByTestId("work-result")).toBeFocused();
    await analyst.screenshot({ path: testInfo.outputPath("work-reveal-mobile.png"), fullPage: true });
    await admin.getByRole("navigation", { name: "Điều hướng không gian", exact: true }).getByRole("link", { name: "Kết quả", exact: true }).click();
    await expect(admin).toHaveURL(/\/admin\/results$/);
    await admin.getByRole("link", { name: `Xem chi tiết ${assignmentId}`, exact: true }).click();
    await expect(admin).toHaveURL(new RegExp(`/admin/results/${assignmentId}import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { SignJWT } from "jose";

const assignmentId = "11111111-1111-4111-8111-111111111111";
const correctLabels = ["Xác minh qua kênh nội bộ đã biết", "Dừng lại và kiểm tra yêu cầu", "Báo qua kênh an toàn chính thức"];
const active = (turn: number) => ({
  finished: false, token: `signed-session-${turn}`, turn: turn + 1, max_turns: 3,
  sender: "Bộ phận Hỗ trợ CNTT", message: "Yêu cầu YC-20418 cần phản hồi. Vui lòng giữ trao đổi trong cuộc hội thoại này.",
  choices: [{ id: ["verify_channel", "pause", "report"][turn], label: correctLabels[turn] }, { id: ["follow_sender", "rush", "ignore"][turn], label: "Tiếp tục theo người nhắn" }],
});
const reveal = {
  finished: true, is_synthetic: true, scenario_version: "staff_helpdesk.v1", rubric_version: "staff_rubric.v1",
  score: 100, results: ["Xác minh qua kênh độc lập", "Dừng trước áp lực", "Báo cáo đúng kênh"].map(criterion => ({ criterion, passed: true, explanation: "Đã chọn hành động an toàn phù hợp." })),
  feedback: "Bạn đã chọn kiểm tra qua kênh độc lập.", feedback_source: "template", prompt_version: "training-feedback.v1",
};

async function localSession(context: BrowserContext, role: "admin" | "analyst", baseURL: string) {
  test.skip(Boolean(process.env.BASE_URL), "Fixture chỉ chạy trên server local; Preview dùng đăng nhập thật ở test riêng.");
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Local e2e server must share its ephemeral signing key with workers.");
  const token = await new SignJWT({ role, userId: `${role}-fixture` }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(secret));
  await context.addCookies([{ name: "scamdesk_session", value: token, url: baseURL, httpOnly: true, sameSite: "Lax" }]);
}

async function assertBlind(page: Page) {
  await expect(page.getByTestId("work-message")).toBeVisible();
  const surface = await page.evaluate(() => ({
    text: document.body.innerText,
    title: document.title,
    attributes: Array.from(document.querySelectorAll("[aria-label], [class], [data-testid]")).flatMap(el => [el.getAttribute("aria-label"), el.getAttribute("class"), el.getAttribute("data-testid")]).join(" "),
  }));
  expect(`${surface.text} ${surface.title} ${surface.attributes}`).not.toMatch(/mô phỏng|diễn tập|luyện tập|synthetic|\bDEMO\b|practice|training|drill/iu);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test("@mock admin activates; analyst gets a work notice; only completion reveals the result on mobile", async ({ browser, baseURL }, testInfo) => {
  test.setTimeout(120000);
  const adminContext = await browser.newContext({ baseURL });
  const analystContext = await browser.newContext({ baseURL, viewport: { width: 360, height: 740 } });
  try {
    await localSession(adminContext, "admin", baseURL!);
    await localSession(analystContext, "analyst", baseURL!);
    let status: "pending" | "in_progress" | "completed" | null = null;
    let turns = 0;
    await adminContext.route("**/api/admin/drills", route => {
      if (route.request().method() === "POST") { status = "pending"; return route.fulfill({ status: 201, json: { id: assignmentId } }); }
      return route.fulfill({ json: { assignments: status ? [{ id: assignmentId, scenario_version: "staff_helpdesk.v1", status, created_at: "2026-12-02T04:00:00Z", started_at: status !== "pending" ? "2026-12-02T04:01:00Z" : null, completed_at: status === "completed" ? "2026-12-02T04:02:00Z" : null, result: status === "completed" ? reveal : null, is_synthetic: true }] : [], events: [] } });
    });
    await analystContext.route("**/api/practice", route => {
      if (route.request().method() === "GET") return route.fulfill({ json: { assignment: status && status !== "completed" ? { id: assignmentId } : null } });
      const body: { action: string; assignmentId?: string } = route.request().postDataJSON();
      if (body.action === "start") { expect(body.assignmentId).toBe(assignmentId); status = "in_progress"; }
      if (body.action === "choose") turns++;
      if (turns >= 3) status = "completed";
      return route.fulfill({ json: turns < 3 ? active(turns) : reveal });
    });
    await adminContext.route(`**/api/admin/drills/${assignmentId}`, route => route.fulfill({ json: { id: assignmentId, scenario_version: "staff_helpdesk.v1", status, created_at: "2026-12-02T04:00:00Z", started_at: "2026-12-02T04:01:00Z", completed_at: "2026-12-02T04:02:00Z", result: reveal, is_synthetic: true } }));
    const admin = await adminContext.newPage();
    const analyst = await analystContext.newPage();
    await admin.goto("/admin");
    await admin.getByRole("navigation", { name: "Điều hướng không gian", exact: true }).getByRole("link", { name: "Quản lý diễn tập", exact: true }).click();
    await expect(admin).toHaveURL(/\/admin\/drills$/);
    await expect(admin.getByText("Chưa có đợt diễn tập.", { exact: false })).toBeVisible();
    await admin.getByRole("button", { name: "Kích hoạt diễn tập", exact: true }).click();
    await expect(admin.getByText("Chờ bắt đầu", { exact: false })).toBeVisible();
    await analyst.goto("/analyst");
    await expect(analyst.getByRole("link", { name: "Mở yêu cầu", exact: true })).toBeVisible({ timeout: 25000 });
    await analyst.getByRole("link", { name: "Mở yêu cầu", exact: true }).click();
    await assertBlind(analyst);
    await analyst.screenshot({ path: testInfo.outputPath("work-before-reveal-mobile.png"), fullPage: true });
    for (const label of correctLabels) {
      await assertBlind(analyst);
      await expect(analyst.getByTestId("work-message")).toBeFocused();
      await analyst.getByRole("button", { name: label, exact: true }).click();
    }
    await expect(analyst.getByRole("heading", { name: "Đây là bài diễn tập an toàn nội bộ" })).toBeVisible();
    await expect(analyst.getByTestId("work-result")).toContainText("100/100");
    await expect(analyst.getByTestId("work-result")).toBeFocused();
    await analyst.screenshot({ path: testInfo.outputPath("work-reveal-mobile.png"), fullPage: true });
));
    await expect(admin.getByText("Điểm: 100/100", { exact: true })).toBeVisible();
    await expect(admin.getByText("Đạt: Xác minh qua kênh độc lập", { exact: true })).toBeVisible();
    await admin.screenshot({ path: testInfo.outputPath("admin-results.png"), fullPage: true });
  } finally { await adminContext.close(); await analystContext.close(); }
});

test("@mock assigned work malformed response is recoverable without self-service", async ({ page, baseURL }) => {
  await localSession(page.context(), "analyst", baseURL!);
  let malformed = true;
  await page.route("**/api/practice", route => route.fulfill({ json: malformed ? { finished: true, score: 999 } : active(0) }));
  await page.goto(`/practice?assignment=${assignmentId}`);
  await expect(page.getByRole("alert").filter({ hasText: "Phản hồi không hợp lệ" })).toBeVisible();
  malformed = false;
  await page.getByRole("button", { name: "Tải lại yêu cầu" }).click();
  await assertBlind(page);
});

test("@mock early ending reveals explicitly and removes active controls", async ({ page, baseURL }) => {
  await localSession(page.context(), "analyst", baseURL!);
  await page.route("**/api/practice", route => route.fulfill({ json: route.request().postDataJSON().action === "finish" ? { ...reveal, score: 0 } : active(0) }));
  await page.goto(`/practice?assignment=${assignmentId}`);
  await assertBlind(page);
  await page.getByRole("button", { name: "Kết thúc trao đổi" }).click();
  await expect(page.getByTestId("work-result")).toContainText("0/100");
  await expect(page.getByRole("button", { name: "Kết thúc trao đổi" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mở phiên mới" })).toHaveCount(0);
});

test("W14 backend thật: admin kích hoạt → analyst thực hiện → kết quả lưu cho admin", async ({ browser, baseURL }, testInfo) => {
  test.skip(!["ADMIN_DEMO_EMAIL", "ADMIN_DEMO_PASSWORD", "ANALYST_DEMO_EMAIL", "ANALYST_DEMO_PASSWORD"].every(name => Boolean(process.env[name])) || (!process.env.BASE_URL && !process.env.DATABASE_URL), "Cần tài khoản admin/analyst và DB đã migration; không thay thế smoke thật bằng fixture.");
  test.setTimeout(180000);
  const adminContext = await browser.newContext({ baseURL });
  const analystContext = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  try {
    expect((await adminContext.request.post("/api/auth/login", { data: { email: process.env.ADMIN_DEMO_EMAIL, password: process.env.ADMIN_DEMO_PASSWORD } })).status()).toBe(200);
    expect((await analystContext.request.post("/api/auth/login", { data: { email: process.env.ANALYST_DEMO_EMAIL, password: process.env.ANALYST_DEMO_PASSWORD } })).status()).toBe(200);
    expect((await analystContext.request.get("/api/admin/drills")).status()).toBe(401);
    expect((await adminContext.request.get("/api/cases")).status()).toBe(401);
    const admin = await adminContext.newPage();
    const analyst = await analystContext.newPage();
    await admin.goto("/admin");
    await admin.getByRole("navigation", { name: "Điều hướng không gian", exact: true }).getByRole("link", { name: "Quản lý diễn tập", exact: true }).click();
    await expect(admin).toHaveURL(/\/admin\/drills$/);
    const activation = admin.waitForResponse(response => response.url().endsWith("/api/admin/drills") && response.request().method() === "POST");
    await admin.getByRole("button", { name: "Kích hoạt diễn tập", exact: true }).click();
    const created = await activation;
    expect(created.status()).toBe(201);
    const { id }: { id: string } = await created.json();
    await analyst.goto("/analyst");
    await expect(analyst.getByRole("link", { name: "Mở yêu cầu", exact: true })).toBeVisible();
    // Có thể còn đợt khác trong hàng đợi; chỉ hoàn tất đợt do chính test tạo.
    await analyst.goto(`/practice?assignment=${id}`);
    for (const label of correctLabels) { await assertBlind(analyst); await analyst.getByRole("button", { name: label, exact: true }).click(); }
    await expect(analyst.getByTestId("work-result")).toContainText("100/100", { timeout: 60000 });
    await analyst.screenshot({ path: testInfo.outputPath("work-result-mobile.png"), fullPage: true });
    const state = await adminContext.request.get("/api/admin/drills");
    const body: { assignments: Array<{ id: string; status: string; result: { score: number } | null }> } = await state.json();
    expect(body.assignments.find(item => item.id === id)).toMatchObject({ status: "completed", result: { score: 100 } });
    await admin.getByRole("navigation", { name: "Điều hướng không gian", exact: true }).getByRole("link", { name: "Kết quả", exact: true }).click();
    await admin.getByRole("link", { name: `Xem chi tiết ${id}`, exact: true }).click();
    await expect(admin.getByText("Điểm: 100/100", { exact: true })).toBeVisible();
    await analyst.goto("/analyst/audit?action=drill_created");
    await expect(analyst.getByText("Không có sự kiện phù hợp.")).toBeVisible();
  } finally { await adminContext.close(); await analystContext.close(); }
});
