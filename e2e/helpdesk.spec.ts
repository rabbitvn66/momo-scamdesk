import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { createSessionToken, SESSION_COOKIE_NAME } from "../src/lib/auth/token";
import { assertDefenseTestDatabase, isDefenseTestDatabase } from "./defense-lab-isolation";

test("@db helpdesk queue enforces ownership and records each transition", async ({ browser, baseURL }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL test local cô lập.");
  assertDefenseTestDatabase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const owner = await browser.newContext({ baseURL });
  const other = await browser.newContext({ baseURL });
  const user = await browser.newContext({ baseURL });
  try {
    for (const [context, role, userId] of [
      [owner, "analyst", "DEMO-helpdesk-owner"],
      [other, "analyst", "DEMO-helpdesk-other"],
      [user, "user", "DEMO-helpdesk-user"],
    ] as const) {
      const token = await createSessionToken({ role, userId });
      await context.addCookies([{ name: SESSION_COOKIE_NAME, value: token, url: baseURL!, httpOnly: true, sameSite: "Lax" }]);
    }
    expect((await user.request.get("/api/analyst/helpdesk")).status()).toBe(401);
    expect((await user.request.post("/api/analyst/helpdesk", { data: { summary: "DEMO yêu cầu hỗ trợ CNTT nội bộ", priority: "medium" } })).status()).toBe(401);
    const created = await owner.request.post("/api/analyst/helpdesk", { data: { summary: "DEMO yêu cầu hỗ trợ CNTT nội bộ", priority: "medium" } });
    expect(created.status()).toBe(201);
    const { item } = await created.json();
    expect(item).toMatchObject({ source: "internal", status: "open", is_synthetic: true });
    expect(item.reference).toMatch(/^DEMO-IT-/);
    const page = await owner.newPage();
    await page.goto("/analyst/helpdesk");
    await expect(page.getByText(item.reference)).toBeVisible();
    expect((await other.request.patch(`/api/analyst/helpdesk/${item.id}`, { data: { action: "resolve" } })).status()).toBe(400);
    expect((await owner.request.patch(`/api/analyst/helpdesk/${item.id}`, { data: { action: "claim" } })).status()).toBe(200);
    await page.reload();
    await expect(page.locator("li").filter({ hasText: item.reference }).getByRole("button", { name: "Hoàn tất" })).toBeVisible();
    const otherPage = await other.newPage();
    await otherPage.goto("/analyst/helpdesk");
    const otherItem = otherPage.locator("li").filter({ hasText: item.reference });
    await expect(otherItem.getByText("Chỉ người phụ trách có thể hoàn tất yêu cầu này.")).toBeVisible();
    await expect(otherItem.getByRole("button", { name: "Hoàn tất" })).toHaveCount(0);
    expect((await other.request.patch(`/api/analyst/helpdesk/${item.id}`, { data: { action: "resolve" } })).status()).toBe(400);
    expect((await owner.request.patch(`/api/analyst/helpdesk/${item.id}`, { data: { action: "resolve" } })).status()).toBe(200);
    const [row] = await sql`select status, assignee from helpdesk_requests where id = ${item.id}`;
    expect(row).toMatchObject({ status: "resolved", assignee: "DEMO-helpdesk-owner" });
    const events = await sql`select action from audit_events where target_type = 'helpdesk_request' and target_id = ${item.id} order by created_at`;
    expect(events.map(event => event.action).sort()).toEqual(["helpdesk_created", "helpdesk_status_changed", "helpdesk_status_changed"].sort());
  } finally {
    await Promise.all([owner.close(), other.close(), user.close(), sql.end()]);
  }
});

test("@db helpdesk link opens a security alert produced by the real login rule", async ({ browser, baseURL }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL test local cô lập.");
  assertDefenseTestDatabase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const analyst = await browser.newContext({ baseURL });
  const testIp = `198.18.0.${100 + Math.floor(Math.random() * 100)}`;
  const from = new Date();
  let requestId: string | undefined;
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const response = await analyst.request.post("/api/auth/login", {
        headers: { "x-forwarded-for": testIp },
        data: { email: "DEMO-unknown@demo.example", password: `DEMO-invalid-${attempt}` },
      });
      expect(response.status()).toBe(401);
    }
    const [alert] = await sql`select id, subject_key from security_alerts
      where rule_code = 'login_brute_force' and updated_at >= ${from} order by updated_at desc limit 1`;
    expect(alert?.id).toBeTruthy();
    const [request] = await sql`insert into helpdesk_requests (reference, source, summary, priority, security_alert_id, is_synthetic)
      values (${`DEMO-IT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`}, 'security_alert', 'DEMO rà soát cảnh báo đăng nhập', 'medium', ${alert.id}, true) returning id, reference`;
    requestId = String(request.id);
    const token = await createSessionToken({ role: "analyst", userId: "DEMO-helpdesk-linked" });
    await analyst.addCookies([{ name: SESSION_COOKIE_NAME, value: token, url: baseURL!, httpOnly: true, sameSite: "Lax" }]);
    const page = await analyst.newPage();
    await page.goto("/analyst/helpdesk");
    await page.locator("li").filter({ hasText: request.reference }).getByRole("link", { name: "Mở sự kiện an ninh" }).click();
    await expect(page).toHaveURL(new RegExp(`/analyst/security\\?alert=${alert.id}`));
    await expect(page.locator("code").filter({ hasText: alert.subject_key })).toBeVisible();
  } finally {
    if (requestId) await sql`delete from helpdesk_requests where id = ${requestId}`;
    await Promise.all([analyst.close(), sql.end()]);
  }
});

test("@db helpdesk orders open high priority before lower priority and work in progress", async ({ browser, baseURL }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL test local cô lập.");
  assertDefenseTestDatabase();
  const context = await browser.newContext({ baseURL });
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const ids: string[] = [];
  try {
    const token = await createSessionToken({ role: "analyst", userId: "DEMO-helpdesk-priority" });
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: token, url: baseURL!, httpOnly: true, sameSite: "Lax" }]);
    for (const priority of ["medium", "low", "high"] as const) {
      const response = await context.request.post("/api/analyst/helpdesk", { data: { summary: `DEMO yêu cầu hỗ trợ kiểm thử mức ${priority}`, priority } });
      expect(response.status()).toBe(201);
      ids.push((await response.json()).item.id);
    }
    expect((await context.request.patch(`/api/analyst/helpdesk/${ids[0]}`, { data: { action: "claim" } })).status()).toBe(200);
    const response = await context.request.get("/api/analyst/helpdesk");
    expect(response.status()).toBe(200);
    const { items }: { items: { id: string }[] } = await response.json();
    const positions = ids.map(id => items.findIndex(item => item.id === id));
    expect(positions.every(index => index >= 0)).toBe(true);
    expect(positions[2]).toBeLessThan(positions[1]);
    expect(positions[1]).toBeLessThan(positions[0]);
  } finally {
    if (ids.length) {
      await sql`delete from audit_events where target_type = 'helpdesk_request' and target_id in ${sql(ids)}`;
      await sql`delete from helpdesk_requests where id in ${sql(ids)}`;
    }
    await Promise.all([context.close(), sql.end()]);
  }
});
