import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { createSessionToken, SESSION_COOKIE_NAME } from "../src/lib/auth/token";
import { assertDefenseTestDatabase, isDefenseTestDatabase } from "./defense-lab-isolation";

test("@db @live-ai Red and Blue complete report stages with the configured Gemini provider", async ({ browser, baseURL }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL test local cô lập.");
  test.skip(!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL,
    "Thiếu GEMINI_API_KEY hoặc GEMINI_MODEL local; fallback/cache không chứng minh Gemini thật.");
  assertDefenseTestDatabase();
  test.setTimeout(120_000);
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const admin = await browser.newContext({ baseURL });
  try {
    await admin.addCookies([{ name: SESSION_COOKIE_NAME,
      value: await createSessionToken({ role: "admin", userId: "DEMO-live-ai-admin" }),
      url: baseURL!, httpOnly: true, sameSite: "Lax" }]);
    const created = await admin.request.post("/api/admin/security-drills", { data: {
      mode: "mixed", quantity: 3, groups: ["helpdesk", "scam_report", "security_event"],
    } });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    const [report] = await sql`select id, ai_result from security_drill_scenarios where run_id = ${id} and type = 'scam_report'`;
    expect(report.ai_result.generator_status).toBe("success");
    expect((await admin.request.patch(`/api/admin/security-drills/${id}`, { data: { action: "activate" } })).status()).toBe(200);
    const evaluated = await admin.request.patch(`/api/admin/security-drills/${id}`, { data: {
      action: "evaluate", scenario_id: report.id,
    } });
    expect(evaluated.status()).toBe(200);
    const [stored] = await sql`select detection from security_drill_scenarios where id = ${report.id}`;
    expect(stored.detection.ai_steps).toMatchObject({ extraction: "success", comparison: "success" });
    expect(stored.detection.ai_status).toBe("success");
    expect(["evaluated", "inconclusive"]).toContain(stored.detection.evaluation_status);
  } finally { await Promise.all([admin.close(), sql.end()]); }
});
