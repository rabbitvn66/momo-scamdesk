import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { createSessionToken, SESSION_COOKIE_NAME } from "../src/lib/auth/token";
import { assertDefenseTestDatabase, isDefenseTestDatabase } from "./defense-lab-isolation";

test("@db Admin điều phối đợt đa loại qua UI; ba hàng đợi cách ly và giữ lịch sử", async ({ browser, baseURL }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL local cô lập.");
  assertDefenseTestDatabase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const admin = await browser.newContext({ baseURL });
  const analyst = await browser.newContext({ baseURL });
  try {
    for (const [context, role] of [[admin, "admin"], [analyst, "analyst"]] as const) {
      const value = await createSessionToken({ role, userId: `DEMO-mixed-${role}` });
      await context.addCookies([{ name: SESSION_COOKIE_NAME, value, url: baseURL!, httpOnly: true, sameSite: "Lax" }]);
    }
    const before = await sql`select (select count(*) from cases)::int as cases, (select count(*) from security_alerts)::int as alerts, (select count(*) from advisories)::int as advisories`;
    const page = await admin.newPage();
    await page.goto("/admin/security-drills");
    await expect(page.getByRole("combobox", { name: "Chế độ" })).toHaveValue("mixed");
    await expect(page.getByRole("checkbox", { name: "Báo cáo lừa đảo" })).toBeChecked();
    const creation = page.waitForResponse(response => response.url().endsWith("/api/admin/security-drills") && response.request().method() === "POST");
    await page.getByRole("button", { name: "Tạo đợt mới" }).click();
    const created = await creation;
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    const card = page.locator("li").filter({ hasText: `DT-${id.slice(-8).toUpperCase()}` }).first();
    await expect(card).toBeVisible();
    const rows = await sql`select id, type, ground_truth, input from security_drill_scenarios where run_id = ${id}`;
    expect(rows.map(row => row.type).sort()).toEqual(["helpdesk", "scam_report", "security_event", "transfer_precheck"]);
    expect(rows.every(row => row.type !== "scam_report" || row.input.is_synthetic === true)).toBe(true);
    await card.getByRole("button", { name: "Kích hoạt" }).click();
    await expect(card.getByText("Đang diễn tập", { exact: false })).toBeVisible();
    const active = await (await admin.request.get(`/api/admin/security-drills/${id}`)).json();
    expect(active.status).toBe("active");
    expect(active.results).toBeNull();
    expect(JSON.stringify(active)).not.toMatch(/ground_truth|fixture_id|rubric_version/);
    await card.getByRole("button", { name: "Tiếp tục phân tích" }).click();
    await expect(card.getByText("Chờ phân tích: 0")).toBeVisible({ timeout: 60000 });
    const evaluated = await (await admin.request.get(`/api/admin/security-drills/${id}`)).json();
    expect(evaluated.analysis).toHaveLength(0);
    const security = await (await analyst.request.get("/api/analyst/work-items?queue=security")).json();
    const helpdesk = await (await analyst.request.get("/api/analyst/work-items?queue=helpdesk")).json();
    const investigation = await (await analyst.request.get("/api/analyst/work-items?queue=investigation")).json();
    expect(security.items.some((item: { id: string }) => rows.some(row => row.type === "security_event" && row.id === item.id))).toBe(true);
    expect(security.items.every((item: { synthetic_label?: string }) => item.synthetic_label === "Dữ liệu giả lập")).toBe(true);
    expect(helpdesk.items.some((item: { assignment_id: string | null }) => item.assignment_id)).toBe(true);
    expect(helpdesk.items.every((item: { synthetic_label?: string }) => !item.synthetic_label)).toBe(true);
    expect(JSON.stringify({ security, helpdesk, investigation })).not.toMatch(/ground_truth|fixture_id|generator_status|rubric_version|run_id/);
    const securityItem = security.items.find((item: { id: string }) => rows.some(row => row.type === "security_event" && row.id === item.id));
    expect((await analyst.request.post("/api/analyst/work-items", { data: { id: securityItem.id, action: "claim" } })).status()).toBe(200);
    expect((await analyst.request.post("/api/analyst/work-items", { data: { id: securityItem.id, action: "resolve", decision: "needs_review" } })).status()).toBe(200);
    const analystPage = await analyst.newPage();
    await analystPage.goto("/analyst/helpdesk");
    await expect(analystPage.getByRole("heading", { name: /Công việc cần xử lý/ })).toBeVisible();
    await analystPage.goto("/analyst/security");
    await expect(analystPage.getByRole("heading", { name: /Công việc cần xử lý/ })).toBeVisible();
    await analystPage.goto("/analyst");
    await expect(analystPage.getByRole("heading", { name: /Công việc cần xử lý/ })).toBeVisible();
    const after = await sql`select (select count(*) from cases)::int as cases, (select count(*) from security_alerts)::int as alerts, (select count(*) from advisories)::int as advisories`;
    expect(after).toEqual(before);
    const end = await admin.request.patch(`/api/admin/security-drills/${id}`, { data: { action: "end" } });
    expect(end.status()).toBe(200);
    const result = await (await admin.request.get(`/api/admin/security-drills/${id}`)).json();
    expect(result.results.distribution).toMatchObject({ helpdesk: 1, scam_report: 1, security_event: 1, transfer_precheck: 1 });
    expect(result.results.matrix.error).toBe(0);
    expect(result.results.blue_ai).toHaveProperty("error", 0);
    expect(result.results.red_ai).toEqual(expect.objectContaining({ timeout: expect.any(Number), error: expect.any(Number) }));
    expect(result.results.reviews).toEqual(expect.arrayContaining([expect.objectContaining({ decision: "needs_review" })]));
    await sql`update security_drill_scenarios set detection = detection - 'queued_at' where id = ${securityItem.id}`;
    const legacy = await (await admin.request.get(`/api/admin/security-drills/${id}`)).json();
    expect(legacy.results.reviews.find((review: { id: string }) => review.id === securityItem.id).wait_ms).toBeNull();
    const second = await admin.request.post("/api/admin/security-drills", { data: { mode: "mixed", quantity: 3,
      groups: ["helpdesk", "transfer_precheck", "security_event"] } });
    expect(second.status()).toBe(201);
    expect((await admin.request.get(`/api/admin/security-drills/${id}`)).status()).toBe(200);
    await expect((await admin.request.get(`/api/admin/security-drills/${id}`)).json()).resolves.toMatchObject({ status: "ended" });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  } finally { await Promise.all([admin.close(), analyst.close(), sql.end()]); }
});

test("@db mixed evaluation serializes retries, rejects other roles and keeps ground truth behind RLS", async ({ browser, baseURL }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL local cô lập.");
  assertDefenseTestDatabase();
  const admin = await browser.newContext({ baseURL });
  const analyst = await browser.newContext({ baseURL });
  const user = await browser.newContext({ baseURL });
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    for (const [context, role] of [[admin, "admin"], [analyst, "analyst"], [user, "user"]] as const) {
      await context.addCookies([{ name: SESSION_COOKIE_NAME,
        value: await createSessionToken({ role, userId: `DEMO-mixed-rbac-${role}` }), url: baseURL!, httpOnly: true, sameSite: "Lax" }]);
    }
    expect((await user.request.get("/api/analyst/work-items?queue=security")).status()).toBe(401);
    expect((await admin.request.get("/api/analyst/work-items?queue=security")).status()).toBe(401);
    expect((await analyst.request.get("/api/admin/security-drills")).status()).toBe(401);
    const created = await admin.request.post("/api/admin/security-drills", { data: { mode: "mixed", quantity: 3,
      groups: ["helpdesk", "transfer_precheck", "security_event"] } });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    expect((await admin.request.patch(`/api/admin/security-drills/${id}`, { data: { action: "activate" } })).status()).toBe(200);
    const [scenario] = await sql`select id from security_drill_scenarios where run_id = ${id} and type = 'security_event'`;
    expect(scenario?.id).toBeTruthy();
    const action = { action: "evaluate", scenario_id: scenario.id };
    expect((await user.request.patch(`/api/admin/security-drills/${id}`, { data: action })).status()).toBe(401);
    expect((await analyst.request.patch(`/api/admin/security-drills/${id}`, { data: action })).status()).toBe(401);
    const attempts = await Promise.all([admin.request.patch(`/api/admin/security-drills/${id}`, { data: action }),
      admin.request.patch(`/api/admin/security-drills/${id}`, { data: action })]);
    expect(attempts.map(response => response.status()).sort()).toEqual([200, 400]);
    expect((await admin.request.patch(`/api/admin/security-drills/${id}`, { data: action })).status()).toBe(400);
    const detail = await (await admin.request.get(`/api/admin/security-drills/${id}`)).json();
    expect(JSON.stringify(detail)).not.toMatch(/ground_truth|fixture_id|rubric_version/);
    const rls = await sql`select relname, relrowsecurity from pg_class where relname in ('security_drill_runs','security_drill_scenarios') order by relname`;
    expect(rls).toHaveLength(2);
    expect(rls.every(row => row.relrowsecurity === true)).toBe(true);
    const grants = await sql`select table_name, grantee from information_schema.role_table_grants
      where table_name in ('security_drill_runs','security_drill_scenarios') and grantee in ('PUBLIC','anon','authenticated')`;
    expect(grants).toHaveLength(0);
    expect((await admin.request.patch(`/api/admin/security-drills/${id}`, { data: { action: "end" } })).status()).toBe(200);
  } finally { await Promise.all([admin.close(), analyst.close(), user.close(), sql.end()]); }
});
