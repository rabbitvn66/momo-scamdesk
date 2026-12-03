import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { createSessionToken, SESSION_COOKIE_NAME } from "../src/lib/auth/token";
import { normalizeEntityValue } from "../src/lib/matching/normalize";
import { assertDefenseTestDatabase, isDefenseTestDatabase } from "./defense-lab-isolation";
import { getOpsSummary } from "../src/lib/db/queries/ops";

test("@db confirmed indicator reaches public lookup, audit, and linked-case graph", async ({ browser, baseURL }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL test local cô lập.");
  assertDefenseTestDatabase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const analyst = await browser.newContext({ baseURL });
  const user = await browser.newContext({ baseURL });
  const identifier = `DEMO-ACC-E2E-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const normalized = normalizeEntityValue("account", identifier);
  expect(normalized.isValid).toBe(true);
  let firstId: string | undefined;
  let secondId: string | undefined;
  try {
    for (const [context, role] of [[analyst, "analyst"], [user, "user"]] as const) {
      const token = await createSessionToken({ role, userId: `DEMO-indicator-${role}` });
      await context.addCookies([{ name: SESSION_COOKIE_NAME, value: token, url: baseURL!, httpOnly: true, sameSite: "Lax" }]);
    }
    const [first] = await sql`insert into cases (source, status, outcome, is_synthetic, summary, scenario_family)
      values ('reporter', 'ready', 'confirmed_scam', true, 'DEMO ca xác nhận A', 'authority') returning id`;
    firstId = String(first.id);
    const [second] = await sql`insert into cases (source, status, outcome, is_synthetic, summary, scenario_family)
      values ('reporter', 'ready', 'confirmed_scam', true, 'DEMO ca xác nhận B', 'authority') returning id`;
    secondId = String(second.id);
    const [entity] = await sql`insert into entities (case_id, type, value_normalized, value_masked, confirmed_by, needs_confirmation)
      values (${firstId}, 'account', ${normalized.normalized}, 'DEMO-ACC-***', 'analyst', false) returning id`;
    await sql`insert into entities (case_id, type, value_normalized, value_masked, confirmed_by, needs_confirmation)
      values (${secondId}, 'account', ${normalized.normalized}, 'DEMO-ACC-***', 'analyst', false)`;
    const before = await user.request.post("/api/lookup", { data: { type: "account", identifier } });
    expect((await before.json()).result).toBe("no_confirmed_match");
    await sql`insert into case_links (case_a, case_b, status, score, config_version, decided_by, decision_reason, decided_at)
      values (${firstId}, ${secondId}, 'confirmed_link', 0.9, 'e2e.synthetic', 'DEMO-indicator-analyst', 'DEMO hai ca có cùng bằng chứng', now())`;
    const promoted = await analyst.request.post(`/api/cases/${firstId}/indicators`, { data: {
      action: "promote", entity_ids: [entity.id], reason: "DEMO đã xác minh hai ca liên quan cùng định danh.",
    } });
    expect(promoted.status()).toBe(200);
    expect((await promoted.json()).promoted).toEqual([entity.id]);
    const matched = await user.request.post("/api/lookup", { data: { type: "account", identifier } });
    expect(matched.status()).toBe(200);
    const lookup = await matched.json();
    expect(lookup.result).toBe("known_confirmed_indicator");
    expect(lookup).not.toHaveProperty("case_id");
    expect(lookup).not.toHaveProperty("identifier");
    const [audit] = await sql`select action, detail from audit_events where action = 'indicators_promoted' and target_id = ${firstId}
      order by created_at desc limit 1`;
    expect(audit).toMatchObject({ action: "indicators_promoted", detail: { promoted_ids: [entity.id] } });
    const page = await analyst.newPage();
    await page.goto("/analyst");
    await expect(page.getByRole("link", { name: new RegExp(firstId.replace(/-/g, "").slice(-8), "i") })).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(secondId.replace(/-/g, "").slice(-8), "i") })).toBeVisible();
    await expect(page.getByText("1 định danh dùng chung")).toBeVisible();
  } finally {
    if (firstId) await sql`delete from cases where id = ${firstId}`;
    if (secondId) await sql`delete from cases where id = ${secondId}`;
    await Promise.all([analyst.close(), user.close(), sql.end()]);
  }
});

test("@db rejected link and matching tactic cannot publish an indicator or create a graph cluster", async ({ browser, baseURL }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL test local cô lập.");
  assertDefenseTestDatabase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const analyst = await browser.newContext({ baseURL });
  const user = await browser.newContext({ baseURL });
  const identifier = `DEMO-ACC-NEG-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const normalized = normalizeEntityValue("account", identifier);
  let firstId: string | undefined;
  let secondId: string | undefined;
  try {
    for (const [context, role] of [[analyst, "analyst"], [user, "user"]] as const) {
      await context.addCookies([{ name: SESSION_COOKIE_NAME,
        value: await createSessionToken({ role, userId: `DEMO-negative-${role}` }), url: baseURL!, httpOnly: true, sameSite: "Lax" }]);
    }
    const [first] = await sql`insert into cases (source, status, outcome, is_synthetic, summary, scenario_family)
      values ('reporter', 'ready', 'confirmed_scam', true, 'DEMO thủ đoạn tương tự A', 'authority') returning id`;
    const [second] = await sql`insert into cases (source, status, outcome, is_synthetic, summary, scenario_family)
      values ('reporter', 'ready', 'confirmed_scam', true, 'DEMO thủ đoạn tương tự B', 'authority') returning id`;
    firstId = String(first.id); secondId = String(second.id);
    const [entity] = await sql`insert into entities (case_id, type, value_normalized, value_masked, confirmed_by, needs_confirmation)
      values (${firstId}, 'account', ${normalized.normalized}, 'DEMO-ACC-***', 'analyst', false) returning id`;
    await sql`insert into entities (case_id, type, value_normalized, value_masked, confirmed_by, needs_confirmation)
      values (${secondId}, 'account', ${normalized.normalized}, 'DEMO-ACC-***', 'analyst', false)`;
    await sql`insert into case_links (case_a, case_b, status, score, config_version, decided_by, decision_reason, decided_at)
      values (${firstId}, ${secondId}, 'rejected_link', 0.83, 'e2e.synthetic', 'DEMO-negative-analyst', 'DEMO tương tự nhưng chưa đủ căn cứ liên kết', now())`;
    const promoted = await analyst.request.post(`/api/cases/${firstId}/indicators`, { data: {
      action: "promote", entity_ids: [entity.id], reason: "DEMO thử ngăn chỉ báo từ liên kết đã bị từ chối.",
    } });
    expect(promoted.status()).toBe(200);
    expect(await promoted.json()).toMatchObject({ promoted: [], skipped: [{ entity_id: entity.id, reason_code: "link_not_confirmed" }] });
    expect((await (await user.request.post("/api/lookup", { data: { type: "account", identifier } })).json()).result).toBe("no_confirmed_match");
    const summary = await getOpsSummary();
    expect(summary.clusters.ok).toBe(true);
    expect(summary.clusters.value?.some(cluster => cluster.case_ids.includes(firstId!) && cluster.case_ids.includes(secondId!))).toBe(false);
  } finally {
    if (firstId) await sql`delete from cases where id = ${firstId}`;
    if (secondId) await sql`delete from cases where id = ${secondId}`;
    await Promise.all([analyst.close(), user.close(), sql.end()]);
  }
});
