import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import seed from "../data/seed/advisories.news.json";

function isIsolatedTestDatabase(): boolean {
  if (
    process.env.E2E_WITH_DB !== "1" ||
    process.env.BASE_URL ||
    !process.env.E2E_TEST_DATABASE_URL ||
    process.env.DATABASE_URL !== process.env.E2E_TEST_DATABASE_URL
  ) {
    return false;
  }
  try {
    const url = new URL(process.env.DATABASE_URL);
    return (
      (url.protocol === "postgresql:" || url.protocol === "postgres:") &&
      ["127.0.0.1", "localhost", "::1"].includes(url.hostname) &&
      /^mori_e2e_[a-z0-9_]+$/.test(decodeURIComponent(url.pathname.slice(1))) &&
      Boolean(url.port)
    );
  } catch {
    return false;
  }
}

const isolated = isIsolatedTestDatabase();
const isolationMessage =
  "Requires E2E_WITH_DB=1, no BASE_URL, and matching DATABASE_URL/E2E_TEST_DATABASE_URL for a local mori_e2e_* database.";
if (process.env.E2E_WITH_DB === "1" && !isolated) throw new Error(isolationMessage);

test.skip(
  !isolated || !process.env.ANALYST_DEMO_EMAIL || !process.env.ANALYST_DEMO_PASSWORD,
  `${isolationMessage} Also requires ANALYST_DEMO_EMAIL and ANALYST_DEMO_PASSWORD.`
);

test("@db isolated editorial draft, concurrent edit, publish, polling and archive", async ({ browser }) => {
  test.setTimeout(180_000);
  const analyst = await browser.newContext();
  const user = await browser.newContext();
  const secondAnalyst = await browser.newContext();
  const editor = await analyst.newPage();
  const publicPage = await user.newPage();
  const rival = await secondAnalyst.newPage();
  const title = `Bản tin kiểm thử ${randomUUID().slice(0, 8)}`;
  const source = seed[0];
  const content = {
    hook: `Khi đọc tin tương tự: ${source.title_vi}`,
    story: source.summary_vi,
    levers: source.levers,
    how_they_manipulate: source.how_they_manipulate,
    warning_signs: source.warning_signs,
    stop_moment: source.stop_moment,
    safe_script: source.safe_script,
    if_happened: source.if_happened,
    reassurance: "Kẻ gian khai thác cảm xúc tự nhiên; bạn có thể dừng lại và tìm hỗ trợ.",
    is_composite: false,
  };
  try {
    for (const page of [editor, rival]) {
      await page.goto("/login");
      await page.getByLabel("Email", { exact: true }).fill(process.env.ANALYST_DEMO_EMAIL!);
      await page.getByLabel("Mật khẩu", { exact: true }).fill(process.env.ANALYST_DEMO_PASSWORD!);
      await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
      await expect(page).toHaveURL(/\/analyst/);
    }
    await publicPage.goto("/alerts");
    const created = await editor.request.post("/api/advisories", { data: { title, audience: "public", category: "fraud", scenario_family: null, content } });
    expect(created.status()).toBe(201);
    const draft = (await created.json()).item as { id: string; updated_at: string; content: typeof content };
    await publicPage.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(publicPage.getByText(title)).toHaveCount(0);

    await editor.goto(`/analyst/intel/${draft.id}`);
    await rival.goto(`/analyst/intel/${draft.id}`);
    await editor.getByLabel("Ảnh tư liệu đã kiểm tra giấy phép").selectOption("/advisories/phone-desk.jpg");
    await editor.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(editor.getByText("Đã lưu bản nháp.", { exact: false })).toBeVisible();
    const savedResponse = await editor.request.get(`/api/advisories/${draft.id}`);
    const saved = (await savedResponse.json()).item as { updated_at: string; content: { image?: { path: string } } };
    expect(saved.content.image?.path).toBe("/advisories/phone-desk.jpg");

    const concurrent = await Promise.all([
      editor.request.patch(`/api/advisories/${draft.id}`, {
        data: { title: `${title} A`, expected_updated_at: saved.updated_at },
      }),
      rival.request.patch(`/api/advisories/${draft.id}`, {
        data: { title: `${title} B`, expected_updated_at: saved.updated_at },
      }),
    ]);
    expect(concurrent.map(response => response.status()).sort()).toEqual([200, 400]);

    const signalCreated = await editor.request.post("/api/advisories", {
      data: {
        title: `${title} tín hiệu`,
        audience: "public",
        category: "fraud",
        scenario_family: "impersonation_nonexistent_family",
        content: { ...content, is_composite: true },
      },
    });
    expect(signalCreated.status()).toBe(201);
    const signalDraft = (await signalCreated.json()).item as { id: string; updated_at: string };
    const signalPublish = await editor.request.post(`/api/advisories/${signalDraft.id}/publish`, {
      data: {
        expected_updated_at: signalDraft.updated_at,
        review_note: "Kiểm thử ngưỡng xuất bản bản tin tổng hợp từ tín hiệu.",
      },
    });
    expect(signalPublish.status()).toBe(400);

    const stale = await rival.request.patch(`/api/advisories/${draft.id}`, { data: {
      title: `${title} sửa song song`, expected_updated_at: draft.updated_at,
    } });
    expect(stale.status()).toBe(400);
    const arbitraryImage = await rival.request.patch(`/api/advisories/${draft.id}`, { data: {
      content: { ...content, image: { ...source.image, path: "/advisories/unapproved.jpg" } },
      expected_updated_at: saved.updated_at,
    } });
    expect(arbitraryImage.status()).toBe(400);

    await editor.getByLabel("Ghi chú duyệt (tối thiểu 10 ký tự để xuất bản)").fill("Đã đối chiếu nguồn và nội dung kiểm thử.");
    await editor.getByRole("checkbox", { name: /Tôi xác nhận/ }).check();
    await editor.getByRole("button", { name: "Xuất bản", exact: true }).click();
    await expect(editor.getByText("Đã xuất bản cảnh báo.")).toBeVisible();
    await publicPage.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await publicPage.getByRole("button", { name: "Có cập nhật mới" }).click();
    await expect(publicPage.getByText(title)).toBeVisible();

    await editor.getByRole("button", { name: "Thu hồi bản tin" }).click();
    await expect(editor.getByText("Đã thu hồi bản tin và lưu nhật ký.")).toBeVisible();
    await publicPage.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(publicPage.getByText(title)).toHaveCount(0);
  } finally {
    await analyst.close(); await user.close(); await secondAnalyst.close();
  }
});
