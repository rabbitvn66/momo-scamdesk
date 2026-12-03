import { test, expect } from "@playwright/test";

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
      await card.getByLabel("Tóm tắt", { exact: true }).fill("Chuyên viên đã rà soát nội dung trong môi trường kiểm thử synthetic.");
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
