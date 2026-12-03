import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { createSessionToken, SESSION_COOKIE_NAME } from "../src/lib/auth/token";
import { assertDefenseTestDatabase, isDefenseTestDatabase } from "./defense-lab-isolation";

test("@db drill batches are atomic and private", async ({ page, context }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL test local cô lập.");
  assertDefenseTestDatabase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    const before = await sql`select (select count(*) from cases)::int as cases, (select count(*) from advisories)::int as advisories`;
    const url = `http://localhost:${process.env.PLAYWRIGHT_PORT || "3000"}`;
    const token = await createSessionToken({ role: "admin", userId: "DEMO-drill-admin" });
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: token, url, httpOnly: true, sameSite: "Lax" }]);
    const created = await page.request.post("/api/admin/security-drills", { data: { quantity: 3 } });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    const starts = await Promise.all([page.request.patch(`/api/admin/security-drills/${id}`, { data: { action: "activate" } }),
      page.request.patch(`/api/admin/security-drills/${id}`, { data: { action: "activate" } })]);
    expect(starts.map(response => response.status()).sort()).toEqual([200, 400]);
    const active = await (await page.request.get(`/api/admin/security-drills/${id}`)).json();
    expect(active.progress.total).toBe(3);
    expect(active.results).toBeNull();
    expect(JSON.stringify(active)).not.toContain("ground_truth");
    const assignments = await sql`select drill_assignment_id from security_drill_scenarios where run_id = ${id}`;
    expect(assignments).toHaveLength(3);
    await context.clearCookies();
    expect((await page.request.get(`/api/admin/security-drills/${id}`)).status()).toBe(401);
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: token, url, httpOnly: true, sameSite: "Lax" }]);
    const ends = await Promise.all([page.request.patch(`/api/admin/security-drills/${id}`, { data: { action: "end" } }),
      page.request.patch(`/api/admin/security-drills/${id}`, { data: { action: "end" } })]);
    expect(ends.map(response => response.status()).sort()).toEqual([200, 400]);
    const ended = await (await page.request.get(`/api/admin/security-drills/${id}`)).json();
    expect(ended.results).toMatchObject({ completed: 0, unprocessed: 3 });
    expect(JSON.stringify(ended)).not.toContain("ground_truth");
    const after = await sql`select (select count(*) from cases)::int as cases, (select count(*) from advisories)::int as advisories`;
    expect(after).toEqual(before);
  } finally { await sql.end(); }
});
