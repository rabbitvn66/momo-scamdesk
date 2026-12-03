import { test, expect } from "@playwright/test";
import postgres from "postgres";

const enabled = process.env.PACKAGE_E2E_ISOLATED === "1";
function isIsolatedTestDatabase(): boolean {
  const database = process.env.DATABASE_URL;
  if (process.env.E2E_WITH_DB !== "1" || process.env.BASE_URL ||
      !database || database !== process.env.E2E_TEST_DATABASE_URL) return false;
  try {
    const url = new URL(database);
    return ["postgres:", "postgresql:"].includes(url.protocol) &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
      Boolean(url.port) && /^mori_e2e_[a-z0-9_]+$/.test(decodeURIComponent(url.pathname.slice(1))) &&
      !url.search && !url.hash;
  } catch { return false; }
}
const isolationMessage = "Package E2E requires matching local test database URLs, explicit port, mori_e2e_* database, no BASE_URL, a test case and analyst credentials.";
const ready = isIsolatedTestDatabase() && Boolean(process.env.E2E_PACKAGE_CASE_ID &&
  process.env.ANALYST_DEMO_EMAIL && process.env.ANALYST_DEMO_PASSWORD);
if (enabled && !ready) throw new Error(isolationMessage);
test.skip(!enabled, "Enable PACKAGE_E2E_ISOLATED=1 for dedicated PostgreSQL package tests.");

test("risk and legal proposals: draft, edit, reload, revision, review, export and copy", async ({ browser }) => {
  test.setTimeout(180_000);
  const caseId = process.env.E2E_PACKAGE_CASE_ID!;
  const analyst = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  const concurrent = await browser.newContext();
  const page = await analyst.newPage();
  const second = await concurrent.newPage();
  try {
    for (const tab of [page, second]) {
      await tab.goto("/login");
      await tab.getByLabel("Email", { exact: true }).fill(process.env.ANALYST_DEMO_EMAIL!);
      await tab.getByLabel("Mật khẩu", { exact: true }).fill(process.env.ANALYST_DEMO_PASSWORD!);
      await tab.getByRole("button", { name: "Đăng nhập", exact: true }).click();
      await expect(tab).toHaveURL(/\/analyst/);
    }
    await page.goto(`/analyst/cases/${caseId}`);
    await expect(page.getByTestId("packages-panel")).toBeVisible();
    for (const recipient of ["risk_lead", "legal"] as const) {
      const created = await page.request.post(`/api/cases/${caseId}/packages`, { data: { recipient } });
      expect(created.status()).toBe(201);
      const draft = await created.json() as { id: string; revision: string; status: string; content: { generation_mode?: string } };
      expect(draft.status).toBe("draft");
      expect(["ai", "fallback", "template"]).toContain(draft.content.generation_mode);
      const url = `/api/cases/${caseId}/packages/${draft.id}`;
      const initial = await second.request.get(url);
      expect(initial.status()).toBe(200);
      const staleRevision = (await initial.json() as { package: { revision: string } }).package.revision;
      await page.reload();
      const card = page.getByTestId(`package-${draft.id}`);
      await card.getByTestId(`package-edit-${draft.id}`).click();
      const summary = card.getByRole("textbox", { name: "Tóm tắt", exact: true });
      await expect(summary).toBeVisible();
      await summary.fill("Chuyên viên đã rà soát nội dung trong môi trường kiểm thử synthetic.");
      await card.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
      await expect(card.getByText("Chuyên viên đã rà soát nội dung trong môi trường kiểm thử synthetic.", { exact: true })).toBeVisible();
      await page.reload();
      await expect(page.getByTestId(`package-${draft.id}`).getByText("Chuyên viên đã rà soát nội dung trong môi trường kiểm thử synthetic.", { exact: true })).toBeVisible();
      const stale = await second.request.patch(url, { data: { status: "reviewed", revision: staleRevision } });
      expect(stale.status()).toBe(400);
      const saved = (await (await page.request.get(url)).json() as { package: { revision: string } }).package;
      const review = await page.request.patch(url, { data: { status: "reviewed", revision: saved.revision } });
      expect(review.status()).toBe(200);
      const reviewed = (await review.json() as { package: { revision: string } }).package;
      const editAfterReview = await second.request.patch(url, { data: { action: "edit", revision: reviewed.revision,
        content: { title: "Không cho sửa", executive_summary: "Không cho sửa", facts_established: [], evidence_summary: [], recommended_actions: [], missing_fields: [] } } });
      expect(editAfterReview.status()).toBe(400);
      const exported = await page.request.patch(url, { data: { status: "exported", revision: reviewed.revision } });
      expect(exported.status()).toBe(200);
      await page.reload();
      const copy = page.getByTestId(`package-copy-${draft.id}`);
      await expect(copy).toBeVisible();
      await copy.click();
      await expect(page.getByText("Đã sao chép nội dung.")).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Mẫu minh họa");
    }
  } finally {
    await analyst.close(); await concurrent.close();
  }
});

test("parallel revisions, creation quota and audit rollback use isolated PostgreSQL", async ({ browser }) => {
  test.setTimeout(120_000);
  const sql = postgres(process.env.DATABASE_URL!, { max: 2 });
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    const [database] = await sql`select current_database() as name`;
    expect(database.name).toMatch(/^mori_e2e_/);
    const [fixture] = await sql`
      select c.id from cases c where c.status = 'ready'
      and not exists (select 1 from owner_action_packages p where p.case_id = c.id)
      order by c.id limit 1`;
    expect(fixture?.id).toBeTruthy();
    const caseId = fixture.id as string;
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(process.env.ANALYST_DEMO_EMAIL!);
    await page.getByLabel("Mật khẩu", { exact: true }).fill(process.env.ANALYST_DEMO_PASSWORD!);
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await expect(page).toHaveURL(/\/analyst/);

    const url = `/api/cases/${caseId}/packages`;
    const responses = await Promise.all(Array.from({ length: 4 }, () =>
      page.request.post(url, { data: { recipient: "risk_lead" } })));
    expect(responses.map(response => response.status()).sort()).toEqual([201, 201, 201, 429]);
    const [count] = await sql`select count(*)::int as total from owner_action_packages
      where case_id = ${caseId} and recipient = 'risk_lead'`;
    expect(count.total).toBe(3);
    const created = await responses.find(response => response.status() === 201)!.json() as {
      id: string; revision: string; content: Record<string, unknown>
    };
    const packageUrl = `${url}/${created.id}`;
    const editContent = {
      title: created.content.title,
      executive_summary: "Bản chỉnh sửa đồng thời trong DB test synthetic.",
      facts_established: created.content.facts_established,
      evidence_summary: created.content.evidence_summary,
      recommended_actions: created.content.recommended_actions,
      missing_fields: created.content.missing_fields,
    };
    const edits = await Promise.all(["A", "B"].map(suffix => page.request.patch(packageUrl, {
      data: { action: "edit", revision: created.revision,
        content: { ...editContent, executive_summary: `${editContent.executive_summary} ${suffix}` } },
    })));
    expect(edits.map(response => response.status()).sort()).toEqual([200, 400]);
    const [auditCount] = await sql`select count(*)::int as total from audit_events
      where target_id = ${created.id} and action = 'edit_package'`;
    expect(auditCount.total).toBe(1);

    await sql`create function task031b_reject_package_audit() returns trigger language plpgsql as $$
      begin if new.action = 'edit_package' then raise exception 'task031b audit failure'; end if;
      return new; end $$`;
    await sql`create trigger task031b_reject_package_audit before insert on audit_events
      for each row execute function task031b_reject_package_audit()`;
    try {
      const before = await page.request.get(packageUrl);
      const saved = (await before.json() as { package: { revision: string } }).package;
      const failed = await page.request.patch(packageUrl, {
        data: { action: "edit", revision: saved.revision, content: {
          ...editContent, executive_summary: "Nội dung phải rollback.",
        } },
      });
      expect(failed.ok()).toBe(false);
      const after = await page.request.get(packageUrl);
      const persisted = (await after.json() as { package: { revision: string } }).package;
      expect(persisted.revision).toBe(saved.revision);
      const [afterAudit] = await sql`select count(*)::int as total from audit_events
        where target_id = ${created.id} and action = 'edit_package'`;
      expect(afterAudit.total).toBe(1);
    } finally {
      await sql`drop trigger task031b_reject_package_audit on audit_events`;
      await sql`drop function task031b_reject_package_audit()`;
    }
  } finally {
    await context.close();
    await sql.end();
  }
});

test("case eligibility, not-scam template, case isolation and role authorization", async ({ browser }) => {
  test.setTimeout(90_000);
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const analyst = await browser.newContext();
  const page = await analyst.newPage();
  try {
    const fixtures = await sql`select c.id, c.status, c.outcome from cases c where
      ((c.status = 'closed' and c.outcome = 'not_scam') or c.status in ('in_progress', 'needs_confirmation'))
      and not exists (select 1 from owner_action_packages p where p.case_id = c.id)
      order by c.id`;
    const closed = fixtures.find(row => row.status === "closed");
    const active = fixtures.find(row => row.status === "in_progress");
    const unconfirmed = fixtures.find(row => row.status === "needs_confirmation");
    expect(closed?.id && active?.id && unconfirmed?.id).toBeTruthy();
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(process.env.ANALYST_DEMO_EMAIL!);
    await page.getByLabel("Mật khẩu", { exact: true }).fill(process.env.ANALYST_DEMO_PASSWORD!);
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await expect(page).toHaveURL(/\/analyst/);

    for (const fixture of [closed!, active!]) {
      const result = await page.request.post(`/api/cases/${fixture.id}/packages`, {
        data: { recipient: "legal" },
      });
      expect(result.status()).toBe(201);
      const created = await result.json() as { id: string; content: { generation_mode: string; recommended_actions: string[] } };
      if (fixture.id === closed!.id) {
        expect(created.content.generation_mode).toBe("template");
        expect(created.content.recommended_actions.join(" ")).toContain("Không đề nghị kiểm soát định danh");
      }
      const [persisted] = await sql`select status, outcome from cases where id = ${fixture.id}`;
      expect(persisted.status).toBe(fixture.status);
      expect(persisted.outcome).toBe(fixture.outcome);
      const wrongCase = await page.request.get(`/api/cases/${unconfirmed!.id}/packages/${created.id}`);
      expect(wrongCase.status()).toBe(404);
    }
    const rejected = await page.request.post(`/api/cases/${unconfirmed!.id}/packages`, {
      data: { recipient: "legal" },
    });
    expect(rejected.status()).toBe(400);

    for (const role of ["user", "admin"] as const) {
      const context = await browser.newContext();
      try {
        const tab = await context.newPage();
        await tab.goto("/login");
        await tab.getByLabel("Email", { exact: true }).fill(process.env[`${role.toUpperCase()}_DEMO_EMAIL`]!);
        await tab.getByLabel("Mật khẩu", { exact: true }).fill(process.env[`${role.toUpperCase()}_DEMO_PASSWORD`]!);
        await tab.getByRole("button", { name: "Đăng nhập", exact: true }).click();
        await expect(tab).toHaveURL(role === "user" ? /\/me/ : /\/admin/);
        const denied = await tab.request.post(`/api/cases/${closed!.id}/packages`, { data: { recipient: "legal" } });
        expect(denied.status()).toBe(401);
      } finally { await context.close(); }
    }
    const anonymous = await browser.newContext();
    try {
      const denied = await anonymous.request.get(`/api/cases/${closed!.id}/packages`);
      expect(denied.status()).toBe(401);
    } finally { await anonymous.close(); }
  } finally {
    await analyst.close();
    await sql.end();
  }
});
