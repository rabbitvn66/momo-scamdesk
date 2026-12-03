import { createHash, createHmac, randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import postgres from "postgres";

function isIsolatedTestDatabase(): boolean {
  if (process.env.E2E_WITH_DB !== "1" || process.env.BASE_URL || !process.env.E2E_TEST_DATABASE_URL ||
      process.env.DATABASE_URL !== process.env.E2E_TEST_DATABASE_URL) return false;
  try {
    const url = new URL(process.env.DATABASE_URL);
    return (url.protocol === "postgresql:" || url.protocol === "postgres:") &&
      ["127.0.0.1", "localhost", "::1"].includes(url.hostname) &&
      /^mori_e2e_[a-z0-9_]+$/.test(decodeURIComponent(url.pathname.slice(1))) &&
      Boolean(url.port);
  } catch { return false; }
}
const isolated = isIsolatedTestDatabase();
const isolationMessage = "Requires E2E_WITH_DB=1, no BASE_URL, and matching DATABASE_URL/E2E_TEST_DATABASE_URL for a local mori_e2e_* database.";
if (process.env.E2E_WITH_DB === "1" && !isolated) throw new Error(isolationMessage);
// Documentation-only IPv6 addresses isolate test rate-limit buckets while
// leaving the real limiter enabled. A new run never reuses an earlier bucket.
const freshHeaders = () => ({ "x-forwarded-for": `2001:db8:${randomBytes(12).toString("hex").match(/.{4}/g)!.join(":")}` });
const testHeaders = freshHeaders();
test.use({ extraHTTPHeaders: testHeaders });
const input = (recipient = "DEMO-ACC-9001") => ({
  recipient, amount_vnd: 45_000_000, memo: "Chuyen tien doi soat tai khoan tam giu",
  context: { first_time_recipient: true, typical_amount_vnd: 2_000_000, guided_by_third_party: true },
});
const credentials = () => ({ idempotency_key: randomBytes(32).toString("hex"), requester_secret: randomBytes(32).toString("hex") });
async function withAssessment(request: APIRequestContext, values: Record<string, unknown>) {
  const response = await request.post("/api/precheck", { data: values, headers: freshHeaders() });
  expect(response.status()).toBe(200);
  const result = await response.json();
  expect(result.assessment_token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  return { ...values, assessment_token: result.assessment_token as string };
}

test("@db TASK030 concurrent retry, token isolation and risk recomputation", async ({ request }) => {
  test.skip(!isolated, isolationMessage);
  test.setTimeout(120000);
  const headers = freshHeaders();
  const keys = credentials();
  const body = await withAssessment(request, { ...input(), ...keys, level: "low", score: 0 });
  const responses = await Promise.all([
    request.post("/api/precheck/refer", { data: body, headers }),
    request.post("/api/precheck/refer", { data: body, headers }),
  ]);
  expect(responses.map(response => response.status()).sort()).toEqual([200, 201]);
  const [first, second] = await Promise.all(responses.map(response => response.json()));
  expect(second.case_id).toBe(first.case_id);
  expect(second.access_token).toBe(first.access_token);
  expect(first.status).toBe("needs_confirmation");
  expect(responses[0].headers()["cache-control"]).toContain("no-store");
  expect((await request.post("/api/precheck/refer", { data: { ...body, amount_vnd: 46_000_000 }, headers })).status()).toBe(409);
  expect((await request.post("/api/precheck/refer", { data: { ...body, requester_secret: credentials().requester_secret }, headers })).status()).toBe(409);
  const [assessmentPayload, assessmentSignature] = body.assessment_token.split(".");
  const tampered = `${assessmentPayload}.${assessmentSignature[0] === "A" ? "B" : "A"}${assessmentSignature.slice(1)}`;
  expect((await request.post("/api/precheck/refer", { data: { ...body, ...credentials(), assessment_token: tampered }, headers })).status()).toBe(400);
  expect((await request.post("/api/precheck/refer", { data: { ...body, ...credentials(), amount_vnd: 46_000_000 }, headers })).status()).toBe(400);
  const path = `/api/precheck/referrals/${first.case_id}`;
  expect((await request.get(path)).status()).toBe(404);
  expect((await request.get(path, { headers: { "x-case-token": "0".repeat(64) } })).status()).toBe(404);
  const other = await request.post("/api/precheck/refer", { data: await withAssessment(request, { ...input("DEMO-ACC-9012"), ...credentials() }), headers });
  expect(other.status()).toBe(201);
  const otherId = (await other.json()).case_id;
  expect((await request.get(`/api/precheck/referrals/${otherId}`, { headers: { "x-case-token": first.access_token } })).status()).toBe(404);
  const own = await request.get(path, { headers: { "x-case-token": first.access_token } });
  expect(own.status()).toBe(200);
  const view = await own.json();
  expect(view).toMatchObject({ status: "needs_confirmation", planned_amount_vnd: 45_000_000, sent_feedback: null });
  expect(Object.keys(view).sort()).toEqual(["case_id", "guidance", "is_synthetic", "level", "planned_amount_vnd", "reference", "sent_feedback", "status", "submitted_at"]);
  const medium = await request.post("/api/precheck/refer", { data: await withAssessment(request, {
    ...input("DEMO-ACC-9013"), amount_vnd: 1_000_000, memo: "OTP trong tình huống mô phỏng",
    context: { first_time_recipient: true, typical_amount_vnd: 1_000_000, guided_by_third_party: false },
    ...credentials(),
  }), headers });
  expect(medium.status()).toBe(201);
  const mediumCase = await medium.json();
  const mediumView = await request.get(`/api/precheck/referrals/${mediumCase.case_id}`, { headers: { "x-case-token": mediumCase.access_token } });
  expect((await mediumView.json()).level).toBe("medium");
  const low = { ...input("DEMO-PHONE-9999"), amount_vnd: 150_000, memo: "Tien an trua",
    context: { first_time_recipient: false, typical_amount_vnd: 200_000, guided_by_third_party: false }, ...credentials(), level: "high" };
  expect((await request.post("/api/precheck/refer", { data: await withAssessment(request, low), headers })).status()).toBe(400);
});

test("@db TASK030 referral token cannot use report review or reporter confirmation", async ({ request }) => {
  test.skip(!isolated, isolationMessage);
  const created = await request.post("/api/precheck/refer", { data: await withAssessment(request, { ...input("DEMO-ACC-9031"), ...credentials() }), headers: freshHeaders() });
  expect(created.status()).toBe(201);
  const { case_id: id, access_token: token } = await created.json();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    const [before] = await sql<{ status: string; amount_vnd: number; audits: number }[]>`
      SELECT status, amount_vnd::int AS amount_vnd,
        (SELECT count(*)::int FROM audit_events WHERE target_id = ${id} AND action = 'reporter_confirm') AS audits
      FROM cases WHERE id = ${id}`;
    expect((await request.get(`/api/cases/${id}`, { headers: { "x-case-token": token } })).status()).toBe(404);
    const denied = await request.patch(`/api/cases/${id}`, { headers: { "x-case-token": token }, data: {
      action: "reporter_confirm", amount_vnd: 1, new_entities: [], entities: [],
    } });
    expect(denied.status()).toBe(404);
    const { confirmCaseAsReporter } = await import("../src/lib/db/queries/analystConfirmation");
    expect(await confirmCaseAsReporter(id, { action: "reporter_confirm", entities: [], new_entities: [], amount_vnd: 1 },
      createHash("sha256").update(token).digest("hex"))).toBe("not_found");
    const [after] = await sql<{ status: string; amount_vnd: number; audits: number }[]>`
      SELECT status, amount_vnd::int AS amount_vnd,
        (SELECT count(*)::int FROM audit_events WHERE target_id = ${id} AND action = 'reporter_confirm') AS audits
      FROM cases WHERE id = ${id}`;
    expect(after).toEqual(before);
    expect(after).toMatchObject({ status: "needs_confirmation", amount_vnd: 45_000_000, audits: 0 });
    expect((await request.get(`/api/precheck/referrals/${id}`, { headers: { "x-case-token": token } })).status()).toBe(200);
  } finally { await sql.end(); }
});

test("@db TASK030 authenticated replay survives risk change and returns current status", async ({ request }) => {
  test.skip(!isolated, isolationMessage);
  const headers = freshHeaders();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const recipient = `DEMO-ACC-${randomBytes(5).toString("hex").toUpperCase()}`;
  const [intelCase] = await sql<{ id: string }[]>`
    INSERT INTO cases (source, is_synthetic, status, summary)
    VALUES ('reporter', true, 'ready', 'Dữ liệu kiểm thử synthetic TASK030B') RETURNING id`;
  try {
    await sql`INSERT INTO entities (case_id, type, value_normalized, value_masked, lookup_eligible, needs_confirmation)
      VALUES (${intelCase.id}, 'account', ${recipient}, 'DEMO-ACC-***', true, false)`;
    const body = await withAssessment(request, { recipient, amount_vnd: 150_000, memo: "Giao dịch mô phỏng", context: {
      first_time_recipient: false, typical_amount_vnd: 150_000, guided_by_third_party: false,
    }, ...credentials() });
    const first = await request.post("/api/precheck/refer", { data: body, headers });
    expect(first.status()).toBe(201);
    const saved = await first.json();
    await sql`UPDATE entities SET lookup_eligible = false WHERE case_id = ${intelCase.id}`;
    const lowNow = await withAssessment(request, { ...body, ...credentials() });
    expect((await request.post("/api/precheck/refer", { data: lowNow, headers })).status()).toBe(400);
    expect((await request.post("/api/precheck/refer", { data: { ...body, requester_secret: credentials().requester_secret }, headers })).status()).toBe(409);
    expect((await request.post("/api/precheck/refer", { data: { ...body, memo: "Đã đổi nội dung" }, headers })).status()).toBe(409);
    await sql`UPDATE cases SET status = 'ready' WHERE id = ${saved.case_id}`;
    const [encoded] = body.assessment_token.split(".");
    const issued = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Record<string, unknown>;
    issued.issued_at = Date.now() - 20 * 60 * 1000;
    issued.expires_at = (issued.issued_at as number) + 15 * 60 * 1000;
    const past = Buffer.from(JSON.stringify(issued)).toString("base64url");
    const signature = createHmac("sha256", process.env.SESSION_SECRET!).update(`precheck-assessment:v1:${past}`).digest("base64url");
    const expiredAssessment = `${past}.${signature}`;
    expect((await request.post("/api/precheck/refer", { data: { ...body, ...credentials(), assessment_token: expiredAssessment }, headers })).status()).toBe(400);
    const replay = await request.post("/api/precheck/refer", { data: { ...body, assessment_token: expiredAssessment }, headers });
    expect(replay.status()).toBe(200);
    expect(await replay.json()).toMatchObject({ case_id: saved.case_id, access_token: saved.access_token, status: "ready", replayed: true });
  } finally {
    await sql`DELETE FROM cases WHERE id = ${intelCase.id}`;
    await sql.end();
  }
});

test("@db TASK030 edited input requires a fresh risk check before referral", async ({ page }) => {
  test.skip(!isolated, isolationMessage);
  test.setTimeout(120000);
  await page.goto("/precheck");
  await page.getByRole("button", { name: /Mẫu 1: Giả danh/ }).click();
  await page.getByRole("button", { name: "Kiểm tra rủi ro (mô phỏng)" }).click();
  await expect(page.getByText(/Rủi ro cao/).first()).toBeVisible();
  await page.locator("#amount_vnd").fill("46000000");
  let referrals = 0;
  page.on("request", request => { if (new URL(request.url()).pathname === "/api/precheck/refer") referrals++; });
  await expect(page.getByRole("button", { name: "Gửi chuyên viên xem xét" })).toHaveCount(0);
  expect(referrals).toBe(0);
  await page.getByRole("button", { name: "Kiểm tra rủi ro (mô phỏng)" }).click();
  await expect(page.getByText(/Rủi ro cao/).first()).toBeVisible();
  await page.getByRole("button", { name: "Gửi chuyên viên xem xét" }).dblclick();
  await expect(page.getByRole("link", { name: "Xem tiến độ và phản hồi" })).toBeVisible();
  expect(referrals).toBe(1);
});

test("@db TASK030 stale check result and in-flight referral cannot cross inputs", async ({ page }) => {
  test.skip(!isolated, isolationMessage);
  test.setTimeout(120000);
  let releaseCheck: () => void = () => {};
  const checkGate = new Promise<void>(resolve => { releaseCheck = resolve; });
  let delayFirstCheck = true;
  await page.route("**/api/precheck", async route => {
    if (!delayFirstCheck) return route.continue();
    delayFirstCheck = false;
    const response = await route.fetch();
    await checkGate;
    await route.fulfill({ response });
  });
  await page.goto("/precheck");
  await page.getByRole("button", { name: /Mẫu 1: Giả danh/ }).click();
  await page.getByRole("button", { name: "Kiểm tra rủi ro (mô phỏng)" }).click();
  await page.getByRole("button", { name: /Mẫu 2:/ }).click();
  releaseCheck();
  await expect(page.getByRole("button", { name: "Kiểm tra rủi ro (mô phỏng)" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Gửi chuyên viên xem xét" })).toHaveCount(0);
  await page.getByRole("button", { name: "Kiểm tra rủi ro (mô phỏng)" }).click();
  await expect(page.getByRole("button", { name: "Gửi chuyên viên xem xét" })).toBeVisible();
  await page.getByRole("button", { name: "Tôi hiểu rủi ro, vẫn tiếp tục (mô phỏng)" }).click();
  await expect(page.getByText(/Xác nhận lần hai:/)).toBeVisible();
  await page.locator("#memo").fill("Đã sửa thông tin mô phỏng");
  await expect(page.getByText(/Xác nhận lần hai:/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Gửi chuyên viên xem xét" })).toHaveCount(0);
  await page.getByRole("button", { name: "Kiểm tra rủi ro (mô phỏng)" }).click();
  await expect(page.getByRole("button", { name: "Gửi chuyên viên xem xét" })).toBeVisible();

  let releaseReferral: () => void = () => {};
  const referralGate = new Promise<void>(resolve => { releaseReferral = resolve; });
  await page.route("**/api/precheck/refer", async route => {
    const response = await route.fetch();
    await referralGate;
    await route.fulfill({ response });
  });
  await page.getByRole("button", { name: "Gửi chuyên viên xem xét" }).click();
  await expect(page.getByRole("button", { name: /Mẫu 1: Giả danh/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Kiểm tra rủi ro (mô phỏng)" })).toBeDisabled();
  await expect(page.locator("#memo")).toBeDisabled();
  releaseReferral();
  await expect(page.getByRole("link", { name: "Xem tiến độ và phản hồi" })).toBeVisible();
});

test("@db TASK030 lost response retries the same committed referral", async ({ page }) => {
  test.skip(!isolated, isolationMessage);
  test.setTimeout(120000);
  let firstAttempt = true;
  await page.route("**/api/precheck/refer", async route => {
    if (firstAttempt) {
      firstAttempt = false;
      const committed = await route.fetch();
      expect(committed.status()).toBe(201);
      await route.abort("failed");
    } else await route.continue();
  });
  await page.goto("/precheck");
  await page.getByRole("button", { name: /Mẫu 1: Giả danh/ }).click();
  await page.getByRole("button", { name: "Kiểm tra rủi ro (mô phỏng)" }).click();
  await expect(page.getByText(/Rủi ro cao/).first()).toBeVisible();
  await page.getByRole("button", { name: "Gửi chuyên viên xem xét" }).click();
  await expect(page.getByText(/Không thể kết nối máy chủ/)).toBeVisible();
  const replay = page.waitForResponse(response => response.url().endsWith("/api/precheck/refer") && response.status() === 200);
  await page.getByRole("button", { name: "Gửi chuyên viên xem xét" }).click();
  expect((await replay).status()).toBe(200);
  await expect(page.getByRole("link", { name: "Xem tiến độ và phản hồi" })).toBeVisible();
  await page.getByRole("link", { name: "Xem tiến độ và phản hồi" }).click();
  await expect(page).toHaveURL(/\/precheck\/cases\/[0-9a-f-]+$/);
  await page.reload();
  await expect(page.getByText("Chờ chuyên viên xác nhận")).toBeVisible();
});

test("@db TASK030 two browser contexts share one case and only sent advice becomes public", async ({ browser, baseURL }) => {
  test.skip(!isolated || !process.env.ANALYST_DEMO_EMAIL || !process.env.ANALYST_DEMO_PASSWORD, isolationMessage + " Analyst demo login is also required.");
  test.setTimeout(240000);
  const reporterContext = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, extraHTTPHeaders: testHeaders });
  const analystContext = await browser.newContext({ baseURL, extraHTTPHeaders: testHeaders });
  try {
    const reporter = await reporterContext.newPage();
    await reporter.goto("/precheck");
    await reporter.getByRole("button", { name: /Mẫu 1: Giả danh/ }).click();
    await reporter.getByRole("button", { name: "Kiểm tra rủi ro (mô phỏng)" }).click();
    await expect(reporter.getByText(/Rủi ro cao/).first()).toBeVisible();
    const referred = reporter.waitForResponse(response => response.url().endsWith("/api/precheck/refer") && response.request().method() === "POST");
    await reporter.getByRole("button", { name: "Gửi chuyên viên xem xét" }).click();
    const created = await referred;
    expect(created.status()).toBe(201);
    const { case_id: caseId, access_token: token } = await created.json();
    await expect(reporter.getByText(/Mã hồ sơ:/).first()).toBeVisible();
    await reporter.getByRole("link", { name: "Xem tiến độ và phản hồi" }).click();
    await expect(reporter).toHaveURL(new RegExp(`/precheck/cases/${caseId}$`));
    await expect(reporter.getByText("Chờ chuyên viên xác nhận")).toBeVisible();
    await reporter.reload();
    await expect(reporter.getByText("Chờ chuyên viên xác nhận")).toBeVisible();
    const lostContext = await browser.newContext({ baseURL, extraHTTPHeaders: testHeaders });
    try {
      const lostPage = await lostContext.newPage();
      await lostPage.goto(`/precheck/cases/${caseId}`);
      await expect(lostPage.getByText(/Phiên truy cập hồ sơ đã mất/)).toBeVisible();
    } finally { await lostContext.close(); }

    expect((await analystContext.request.post("/api/auth/login", { data: {
      email: process.env.ANALYST_DEMO_EMAIL, password: process.env.ANALYST_DEMO_PASSWORD,
    } })).status()).toBe(200);
    const analyst = await analystContext.newPage();
    await analyst.goto(`/analyst/cases/${caseId}`);
    const panel = analyst.getByTestId("referral-feedback-panel");
    await expect(panel).toContainText("Yêu cầu kiểm tra chuyển tiền");
    await expect(panel).toContainText("Số tiền trong hồ sơ là dự kiến");
    await analyst.getByRole("group", { name: "Kiểm tra định danh hiện có" }).getByRole("checkbox").first().check();
    await analyst.getByRole("button", { name: "Xác nhận & chuyển Sẵn sàng" }).click();
    await expect(panel.getByLabel("Khuyến nghị cho người gửi")).toBeEnabled();
    const advice = "Tôi đã kiểm tra thông tin mô phỏng. Hãy tạm dừng chuyển tiền và xác minh người nhận qua kênh chính thức do bạn tự tra cứu; chưa thể khẳng định giao dịch an toàn.";
    await panel.getByLabel("Khuyến nghị cho người gửi").fill(advice);
    await panel.getByRole("button", { name: "Lưu bản nháp" }).click();
    await expect(panel).toContainText("Đã lưu bản nháp");
    await reporter.getByRole("button", { name: "Tải lại tiến độ" }).click();
    await expect(reporter.getByText("Chưa có phản hồi được gửi.")).toBeVisible();
    await expect(reporter.getByText(advice)).toHaveCount(0);
    await panel.getByRole("button", { name: "Kiểm tra trước khi gửi" }).click();
    await panel.getByRole("button", { name: "Xác nhận gửi phản hồi" }).click();
    await expect(panel).toContainText("Đã gửi cho người dùng");
    await reporter.getByRole("button", { name: "Tải lại tiến độ" }).click();
    await expect(reporter.getByText(advice)).toBeVisible();
    expect((await analystContext.request.get(`/api/cases/${caseId}/referral`)).status()).toBe(200);
    await analyst.goto(`/analyst/audit?target_id=${caseId}&action=precheck_feedback_sent`);
    await expect(analyst.getByTestId("audit-table").getByRole("row").filter({ hasText: "Gửi phản hồi người dùng" })).toHaveCount(1);
    expect(token).toMatch(/^[a-f0-9]{64}$/);
  } finally { await reporterContext.close(); await analystContext.close(); }
});

test("@db TASK030 stale analyst drafts conflict and sent feedback is immutable", async ({ browser, baseURL }) => {
  test.skip(!isolated || !process.env.ANALYST_DEMO_EMAIL || !process.env.ANALYST_DEMO_PASSWORD, isolationMessage + " Analyst demo login is also required.");
  test.setTimeout(120000);
  const reporter = await browser.newContext({ baseURL, extraHTTPHeaders: testHeaders });
  const firstAnalyst = await browser.newContext({ baseURL, extraHTTPHeaders: testHeaders });
  const secondAnalyst = await browser.newContext({ baseURL, extraHTTPHeaders: testHeaders });
  try {
    const created = await reporter.request.post("/api/precheck/refer", { data: await withAssessment(reporter.request, { ...input("DEMO-ACC-9011"), ...credentials() }), headers: freshHeaders() });
    expect(created.status()).toBe(201);
    const { case_id: id, access_token: token } = await created.json();
    for (const context of [firstAnalyst, secondAnalyst]) {
      expect((await context.request.post("/api/auth/login", { data: {
        email: process.env.ANALYST_DEMO_EMAIL, password: process.env.ANALYST_DEMO_PASSWORD,
      } })).status()).toBe(200);
    }
    const detail = await firstAnalyst.request.get(`/api/cases/${id}`);
    const caseData = await detail.json();
    const confirmed = await firstAnalyst.request.patch(`/api/cases/${id}`, { data: {
      action: "analyst_confirm", amount_vnd: 45_000_000,
      entities: caseData.case.entities.map((entity: { id: string; value_normalized: string }) => ({ id: entity.id, value: entity.value_normalized })),
    } });
    expect(confirmed.status()).toBe(200);
    const endpoint = `/api/cases/${id}/feedback`;
    const payload = { action: "draft", expected_version: null, content: "Tạm dừng giao dịch và xác minh người nhận qua kênh chính thức đã biết trước khi quyết định." };
    const [a, b] = await Promise.all([firstAnalyst.request.post(endpoint, { data: payload }), secondAnalyst.request.post(endpoint, { data: payload })]);
    expect([a.status(), b.status()].sort()).toEqual([200, 409]);
    const winner = a.status() === 200 ? a : b;
    const loser = a.status() === 200 ? secondAnalyst : firstAnalyst;
    const draft = (await winner.json()).feedback;
    expect((await loser.request.post(endpoint, { data: payload })).status()).toBe(409);
    const hidden = await reporter.request.get(`/api/precheck/referrals/${id}`, { headers: { "x-case-token": token } });
    expect((await hidden.json()).sent_feedback).toBeNull();
    const sent = await firstAnalyst.request.post(endpoint, { data: { action: "send", expected_version: draft.version, content: null } });
    expect(sent.status()).toBe(200);
    expect((await firstAnalyst.request.post(endpoint, { data: { ...payload, expected_version: draft.version } })).status()).toBe(409);
    const visible = await reporter.request.get(`/api/precheck/referrals/${id}`, { headers: { "x-case-token": token } });
    expect((await visible.json()).sent_feedback.content).toBe(payload.content);
  } finally { await reporter.close(); await firstAnalyst.close(); await secondAnalyst.close(); }
});

test("@db TASK030 entity and audit failures roll back the whole referral", async ({ request }) => {
  test.skip(!isolated, isolationMessage);
  test.setTimeout(60000);
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const rollbackHeaders = freshHeaders();
  try {
    for (const stage of ["entity", "audit"] as const) {
      const marker = `TASK030-${stage.toUpperCase()}-${Date.now()}`;
      const triggerTable = stage === "entity" ? "entities" : "audit_events";
      const triggerCondition = stage === "entity" ? "NEW.value_normalized = 'DEMO-ACC-ROLLBACK'" : "NEW.action = 'precheck_referred'";
      await sql.unsafe(`CREATE OR REPLACE FUNCTION task030_fail_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF ${triggerCondition} THEN RAISE EXCEPTION 'task030 test failure'; END IF; RETURN NEW; END $$`);
      await sql.unsafe(`CREATE TRIGGER task030_fail_before_insert BEFORE INSERT ON ${triggerTable} FOR EACH ROW EXECUTE FUNCTION task030_fail_insert()`);
      try {
        const body = await withAssessment(request, { ...input("DEMO-ACC-ROLLBACK"),
          memo: `Chuyen tien doi soat ${marker}`, ...credentials() });
        const response = await request.post("/api/precheck/refer", { headers: rollbackHeaders, data: body });
        expect(response.status()).toBe(503);
        const [count] = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM cases WHERE raw_text LIKE ${`%${marker}%`}`;
        expect(count?.count).toBe(0);
      } finally { await sql.unsafe(`DROP TRIGGER task030_fail_before_insert ON ${triggerTable}`); }
    }
  } finally {
    await sql.unsafe("DROP FUNCTION IF EXISTS task030_fail_insert()");
    await sql.end();
  }
});
