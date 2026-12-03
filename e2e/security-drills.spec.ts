import { expect, test, type BrowserContext } from "@playwright/test";
import postgres from "postgres";
import { createSessionToken, SESSION_COOKIE_NAME } from "../src/lib/auth/token";
import { assertDefenseTestDatabase, isDefenseTestDatabase } from "./defense-lab-isolation";

async function signIn(context: BrowserContext, role: "admin" | "analyst", baseURL: string) {
  const token = await createSessionToken({ role, userId: `DEMO-batch-${role}` });
  await context.addCookies([{ name: SESSION_COOKIE_NAME, value: token, url: baseURL, httpOnly: true, sameSite: "Lax" }]);
}

async function finishAssignment(context: BrowserContext, id: string) {
  let response = await context.request.post("/api/practice", { data: { action: "start", assignmentId: id } });
  expect(response.status()).toBe(200);
  let state: { finished: boolean; token?: string; score?: number } = await response.json();
  for (const choice of ["verify_channel", "pause", "report"] as const) {
    expect(state.finished).toBe(false);
    response = await context.request.post("/api/practice", { data: { action: "choose", token: state.token, choice } });
    expect(response.status()).toBe(200);
    state = await response.json();
  }
  expect(state.finished).toBe(true);
  return state;
}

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
    const storedVariants = await sql`select input, ai_result from security_drill_scenarios where run_id = ${id}`;
    expect(storedVariants).toHaveLength(3);
    expect(new Set(storedVariants.map(row => row.input.variant.reference)).size).toBe(3);
    expect(storedVariants.every(row => ["success", "cached", "fallback"].includes(row.ai_result.generator_status))).toBe(true);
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
    expect(ended.results.red_ai.success + ended.results.red_ai.cached + ended.results.red_ai.fallback).toBe(3);
    expect(JSON.stringify(ended)).not.toContain("ground_truth");
    const after = await sql`select (select count(*) from cases)::int as cases, (select count(*) from advisories)::int as advisories`;
    expect(after).toEqual(before);
  } finally { await sql.end(); }
});

test("@db draft ending retains every unactivated scenario without a fabricated miss", async ({ browser, baseURL }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL test local cô lập.");
  assertDefenseTestDatabase();
  const admin = await browser.newContext({ baseURL });
  try {
    await signIn(admin, "admin", baseURL!);
    const created = await admin.request.post("/api/admin/security-drills", { data: { quantity: 2 } });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    const ended = await admin.request.patch(`/api/admin/security-drills/${id}`, { data: { action: "end" } });
    expect(ended.status()).toBe(200);
    const detail = await (await admin.request.get(`/api/admin/security-drills/${id}`)).json();
    expect(detail).toMatchObject({ status: "ended", progress: { total: 2, not_activated: 2, unprocessed: 0, missed: 0, completed: 0 },
      results: { not_activated: 2, unprocessed: 0, missed: 0, error: 0, completed: 0, scores: [] } });
    expect(JSON.stringify(detail)).not.toContain("ground_truth");
  } finally { await admin.close(); }
});

test("@db batch auto-completes; old APIs lock results and cannot cancel one linked assignment", async ({ browser, baseURL }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL test local cô lập.");
  assertDefenseTestDatabase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const admin = await browser.newContext({ baseURL });
  const analyst = await browser.newContext({ baseURL });
  try {
    await signIn(admin, "admin", baseURL!);
    await signIn(analyst, "analyst", baseURL!);
    const created = await admin.request.post("/api/admin/security-drills", { data: { quantity: 2 } });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    expect((await admin.request.patch(`/api/admin/security-drills/${id}`, { data: { action: "activate" } })).status()).toBe(200);
    const assignments = await sql`select drill_assignment_id from security_drill_scenarios where run_id = ${id} order by id`;
    expect(assignments).toHaveLength(2);
    const first = String(assignments[0].drill_assignment_id), second = String(assignments[1].drill_assignment_id);
    const [firstVariant] = await sql`select input from security_drill_scenarios where drill_assignment_id = ${first}`;
    const opening = await analyst.request.post("/api/practice", { data: { action: "start", assignmentId: first } });
    expect((await opening.json()).message).toContain(firstVariant.input.variant.reference);
    expect((await admin.request.post(`/api/admin/drills/${second}/cancel`)).status()).toBe(400);
    const receipt = await finishAssignment(analyst, first);
    expect(receipt).toMatchObject({ finished: true, result_pending: true });
    expect(JSON.stringify(receipt)).not.toMatch(/is_synthetic|synthetic|diễn tập|mô phỏng|luyện tập|score|rubric|feedback|scenario_version/iu);
    const pendingReplay = await analyst.request.post("/api/practice", { data: { action: "start", assignmentId: first } });
    expect(await pendingReplay.json()).toEqual(receipt);
    const active = await (await admin.request.get(`/api/admin/security-drills/${id}`)).json();
    expect(active).toMatchObject({ status: "active", progress: { total: 2, completed: 1, pending: 1 }, results: null });
    const oldList = await (await admin.request.get("/api/admin/drills")).json();
    expect(oldList.assignments.find((item: { id: string }) => item.id === first)).toMatchObject({ status: "completed", result: null, result_locked: true });
    expect(await (await admin.request.get(`/api/admin/drills/${first}`)).json()).toMatchObject({ result: null, result_locked: true });
    const resultPage = await admin.newPage();
    await resultPage.goto(`/admin/results/${first}`);
    await expect(resultPage.getByText("Kết quả chỉ hiện khi toàn bộ đợt diễn tập kết thúc.")).toBeVisible();
    await expect(resultPage.getByRole("heading", { name: "Điểm: 100/100" })).toHaveCount(0);
    const auditBefore = await (await admin.request.get("/api/admin/drills/audit")).json();
    expect(auditBefore.events.some((event: { action: string }) => event.action === "security_drill_created")).toBe(true);
    const analystAudit = await analyst.newPage();
    await analystAudit.goto("/analyst/audit?action=security_drill_created");
    await expect(analystAudit.getByText("Không có sự kiện phù hợp.")).toBeVisible();
    const [redAudit] = await sql`select id from audit_events where target_type = 'ai_task' and target_id = 'drill_red_generation' order by created_at desc limit 1`;
    expect(redAudit).toBeDefined();
    await analystAudit.goto(`/analyst/audit?target_id=${redAudit.id}`);
    await expect(analystAudit.getByText("Không có sự kiện phù hợp.")).toBeVisible();
    const adminRedAudit = await (await admin.request.get("/api/admin/drills/audit")).json();
    expect(adminRedAudit.events.some((event: { action: string }) => event.action === "drill_red_generated")).toBe(true);
    expect(await finishAssignment(analyst, second)).toMatchObject({ finished: true, score: 100 });
    const released = await analyst.request.post("/api/practice", { data: { action: "start", assignmentId: first } });
    expect(await released.json()).toMatchObject({ finished: true, score: 100 });
    const completed = await (await admin.request.get(`/api/admin/security-drills/${id}`)).json();
    expect(completed).toMatchObject({ status: "completed", progress: { total: 2, completed: 2, pending: 0, in_progress: 0 },
      results: { completed: 2, unprocessed: 0, scores: [{ score: 100 }, { score: 100 }] } });
    expect(await (await admin.request.get(`/api/admin/drills/${first}`)).json()).toMatchObject({ result: { score: 100 }, result_locked: false });
    const rows = await sql`select status from security_drill_scenarios where run_id = ${id}`;
    expect(rows.map(row => row.status)).toEqual(["completed", "completed"]);
    await analystAudit.goto("/analyst/audit?action=security_drill_completed");
    await expect(analystAudit.getByText("Không có sự kiện phù hợp.")).toBeVisible();
  } finally { await Promise.all([sql.end(), admin.close(), analyst.close()]); }
});

test("@db analyst completion and Admin end serialize to one terminal run state", async ({ browser, baseURL }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL test local cô lập.");
  assertDefenseTestDatabase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const admin = await browser.newContext({ baseURL });
  const analyst = await browser.newContext({ baseURL });
  try {
    await signIn(admin, "admin", baseURL!);
    await signIn(analyst, "analyst", baseURL!);
    const created = await admin.request.post("/api/admin/security-drills", { data: { quantity: 1 } });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    expect((await admin.request.patch(`/api/admin/security-drills/${id}`, { data: { action: "activate" } })).status()).toBe(200);
    const [row] = await sql`select drill_assignment_id from security_drill_scenarios where run_id = ${id}`;
    let response = await analyst.request.post("/api/practice", { data: { action: "start", assignmentId: row.drill_assignment_id } });
    expect(response.status()).toBe(200);
    for (const choice of ["verify_channel", "pause"] as const) {
      const state = await response.json();
      response = await analyst.request.post("/api/practice", { data: { action: "choose", token: state.token, choice } });
      expect(response.status()).toBe(200);
    }
    const state = await response.json();
    const [finished, ended] = await Promise.all([
      analyst.request.post("/api/practice", { data: { action: "choose", token: state.token, choice: "report" } }),
      admin.request.patch(`/api/admin/security-drills/${id}`, { data: { action: "end" } }),
    ]);
    expect([finished.status(), ended.status()].sort()).toEqual([200, 400]);
    const detail = await (await admin.request.get(`/api/admin/security-drills/${id}`)).json();
    expect(["completed", "ended"]).toContain(detail.status);
    const [stored] = await sql`select s.status as scenario_status, a.status as assignment_status from security_drill_scenarios s join drill_assignments a on a.id = s.drill_assignment_id where s.run_id = ${id}`;
    if (detail.status === "completed") {
      expect(stored).toMatchObject({ scenario_status: "completed", assignment_status: "completed" });
      expect(detail.progress).toMatchObject({ completed: 1, unprocessed: 0, missed: 0 });
    } else {
      expect(stored).toMatchObject({ scenario_status: "missed", assignment_status: "cancelled" });
      expect(detail.progress).toMatchObject({ completed: 0, unprocessed: 1, missed: 0 });
    }
  } finally { await Promise.all([sql.end(), admin.close(), analyst.close()]); }
});
