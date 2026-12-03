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
