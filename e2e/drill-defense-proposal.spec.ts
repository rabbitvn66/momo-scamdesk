import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { createSessionToken, SESSION_COOKIE_NAME } from "../src/lib/auth/token";
import { getDefenseFixture } from "../src/lib/defense-lab/fixtures";
import { assertDefenseTestDatabase, isDefenseTestDatabase } from "./defense-lab-isolation";

test("@db a drill gap links to a reviewed Defense Lab proposal; failed retest cannot verify it", async ({ browser, baseURL }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL local cô lập.");
  assertDefenseTestDatabase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const admin = await browser.newContext({ baseURL });
  const fixture = getDefenseFixture("DEMO-LAB-003")!;
  let drillRunId: string | null = null;
  let labRunId: string | null = null;
  let retestId: string | null = null;
  let proposalId: string | null = null;
  try {
    await admin.addCookies([{ name: SESSION_COOKIE_NAME,
      value: await createSessionToken({ role: "admin", userId: "DEMO-gap-admin" }),
      url: baseURL!, httpOnly: true, sameSite: "Lax" }]);
    const [drillRun] = await sql`insert into security_drill_runs (created_by) values ('DEMO-gap-admin') returning id`;
    drillRunId = String(drillRun.id);
    const [scenario] = await sql`insert into security_drill_scenarios (run_id,type,input,ground_truth,ai_result)
      values (${drillRunId}, 'transfer_precheck', ${sql.json({ kind: "transfer_precheck", input: fixture.input, intelligence: fixture.intelligence })},
        ${sql.json({ truth: "positive", fixture_id: fixture.id })}, ${sql.json({ generator_status: "fallback", reason: "test_fixture" })}) returning id`;
    expect((await admin.request.patch(`/api/admin/security-drills/${drillRunId}`, { data: { action: "activate" } })).status()).toBe(200);
    expect((await admin.request.patch(`/api/admin/security-drills/${drillRunId}`, { data: {
      action: "evaluate", scenario_id: scenario.id,
    } })).status()).toBe(200);
    const drillDetail = await (await admin.request.get(`/api/admin/security-drills/${drillRunId}`)).json();
    expect(drillDetail.results.matrix.FN).toBe(1);
    const page = await admin.newPage();
    await page.goto("/admin/security-drills");
    const card = page.getByRole("listitem").filter({ hasText: `DT-${drillRunId.slice(-8).toUpperCase()}` }).first();
    await card.getByRole("button", { name: "Xem tiến độ/kết quả" }).click();
    await card.getByRole("link", { name: "Đối chiếu trong Phòng kiểm thử phòng vệ" }).click();
    await expect(page).toHaveURL(/\/admin\/defense-lab\?fixture=DEMO-LAB-003/);
    await expect(page.getByText(/Nguồn: đợt diễn tập/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Chạy đã chọn (1)" })).toBeVisible();

    const baseline = await admin.request.post("/api/admin/defense-lab", { data: { mode: "rules", fixture_ids: [fixture.id] } });
    expect(baseline.status()).toBe(200);
    labRunId = (await baseline.json()).run.id;
    const evaluated = await admin.request.post(`/api/admin/defense-lab/runs/${labRunId}`, { data: { fixture_id: fixture.id } });
    expect((await evaluated.json()).run.results[0].status).toBe("fail");
    const forged = await admin.request.post("/api/admin/defense-lab/proposals", { data: {
      run_id: labRunId, fixture_id: fixture.id, impact: "high", kind: "rule_review",
      hypothesis: "DEMO thử tham chiếu một tình huống nguồn không tồn tại.",
      recommendation: "DEMO không lưu đề xuất nếu nguồn không xác thực.",
      drill_source: { drill_run_id: drillRunId, drill_scenario_id: crypto.randomUUID() },
    } });
    expect(forged.status()).toBe(400);
    const created = await admin.request.post("/api/admin/defense-lab/proposals", { data: {
      run_id: labRunId, fixture_id: fixture.id, impact: "high", kind: "rule_review",
      hypothesis: "DEMO luật hiện tại chưa nhận ra tình huống rủi ro này.",
      recommendation: "DEMO rà soát điều kiện luật rồi kiểm thử lại trên cùng fixture.",
      drill_source: { drill_run_id: drillRunId, drill_scenario_id: scenario.id },
    } });
    expect(created.status()).toBe(200);
    const proposal = (await created.json()).proposal;
    proposalId = proposal.id;
    expect(proposal.drill_source).toMatchObject({ drill_run_id: drillRunId, drill_scenario_id: scenario.id,
      classification: "FN" });
    for (const status of ["reviewed", "accepted"] as const) {
      const review = await admin.request.patch(`/api/admin/defense-lab/proposals/${proposalId}`, { data: {
        status, note: `DEMO quản trị viên đã ${status} đề xuất dựa trên bằng chứng.`,
      } });
      expect(review.status()).toBe(200);
    }
    const retest = await admin.request.post("/api/admin/defense-lab", { data: { mode: "rules", fixture_ids: [fixture.id] } });
    retestId = (await retest.json()).run.id;
    await admin.request.post(`/api/admin/defense-lab/runs/${retestId}`, { data: { fixture_id: fixture.id } });
    const premature = await admin.request.patch(`/api/admin/defense-lab/proposals/${proposalId}`, { data: {
      status: "verified", note: "DEMO chưa cải thiện, không được xác nhận thành công.", retest_id: retestId,
    } });
    expect(premature.status()).toBe(400);
    const [stored] = await sql`select document from defense_proposals where id = ${proposalId}`;
    expect(stored.document.status).toBe("accepted");
  } finally {
    if (proposalId) await sql`delete from defense_proposals where id = ${proposalId}`;
    if (retestId) await sql`delete from defense_test_runs where id = ${retestId}`;
    if (labRunId) await sql`delete from defense_test_runs where id = ${labRunId}`;
    if (drillRunId) {
      await sql`delete from security_drill_scenarios where run_id = ${drillRunId}`;
      await sql`delete from security_drill_runs where id = ${drillRunId}`;
    }
    await Promise.all([admin.close(), sql.end()]);
  }
});
