import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { createSessionToken, SESSION_COOKIE_NAME } from "../src/lib/auth/token";
import { assertDefenseTestDatabase, isDefenseTestDatabase } from "./defense-lab-isolation";

test("@db Admin and Analyst finish a mixed run through their real screens", async ({ browser, baseURL }) => {
  test.setTimeout(60_000);
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL local cô lập.");
  assertDefenseTestDatabase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const admin = await browser.newContext({ baseURL });
  const analyst = await browser.newContext({ baseURL });
  await analyst.setExtraHTTPHeaders({ "x-forwarded-for": `198.18.2.${100 + Math.floor(Math.random() * 100)}` });
  try {
    for (const [context, role] of [[admin, "admin"], [analyst, "analyst"]] as const) {
      await context.addCookies([{ name: SESSION_COOKIE_NAME,
        value: await createSessionToken({ role, userId: `DEMO-ui-${role}` }), url: baseURL!, httpOnly: true, sameSite: "Lax" }]);
    }
    const adminPage = await admin.newPage();
    const analystPage = await analyst.newPage();
    await adminPage.goto("/admin/security-drills");
    await adminPage.getByRole("checkbox", { name: "Báo cáo lừa đảo" }).uncheck();
    await adminPage.getByRole("spinbutton", { name: /Số lượt/ }).fill("3");
    const created = adminPage.waitForResponse(response => response.url().endsWith("/api/admin/security-drills") && response.request().method() === "POST");
    await adminPage.getByRole("button", { name: "Tạo đợt mới" }).click();
    const { id } = await (await created).json();
    const card = adminPage.getByRole("listitem").filter({ hasText: `DT-${id.slice(-8).toUpperCase()}` }).first();
    await card.getByRole("button", { name: "Kích hoạt" }).click();
    await expect(card.getByText("Đang diễn tập", { exact: false })).toBeVisible();
    await card.getByRole("button", { name: "Tiếp tục phân tích" }).click();
    await expect(card.getByText("Chờ phân tích: 0")).toBeVisible({ timeout: 60000 });
    const rows = await sql`select id, type, status, drill_assignment_id from security_drill_scenarios where run_id = ${id}`;
    expect(rows.map(row => row.type).sort()).toEqual(["helpdesk", "security_event", "transfer_precheck"]);
    const investigation = rows.find(row => row.type === "transfer_precheck")!;
    const security = rows.find(row => row.type === "security_event")!;
    const helpdesk = rows.find(row => row.type === "helpdesk")!;
    expect(investigation.status).toBe("queued");
    expect(security.status).toBe("queued");

    for (const [path, row] of [["/analyst", investigation], ["/analyst/security", security]] as const) {
      await analystPage.goto(path);
      const work = analystPage.getByRole("listitem").filter({ hasText: `CV-${String(row.id).slice(-8).toUpperCase()}` }).first();
      await expect(work).toBeVisible();
      await work.getByRole("button", { name: "Tiếp nhận" }).click();
      await expect(work.getByRole("button", { name: "Cần kiểm tra thêm" })).toBeVisible();
      await work.getByRole("button", { name: "Cần kiểm tra thêm" }).click();
      await expect(work).toHaveCount(0);
      await card.getByRole("button", { name: "Xem tiến độ/kết quả" }).click();
    }

    await analystPage.goto("/analyst/helpdesk");
    const helpdeskWork = analystPage.getByRole("listitem").filter({ hasText: `CV-${String(helpdesk.id).slice(-8).toUpperCase()}` }).first();
    await expect(helpdeskWork).toBeVisible();
    await helpdeskWork.getByRole("link", { name: "Mở yêu cầu" }).click();
    await expect(analystPage).toHaveURL(new RegExp(`/practice\\?assignment=${helpdesk.drill_assignment_id}`));
    for (const label of ["Xác minh qua kênh nội bộ đã biết", "Dừng lại và kiểm tra yêu cầu", "Báo qua kênh an toàn chính thức"]) {
      await analystPage.getByRole("button", { name: label, exact: true }).click();
    }
    await expect(analystPage.getByTestId("work-result")).toBeVisible();
    await card.getByRole("button", { name: "Xem tiến độ/kết quả" }).click();
    await expect(card.getByText("Đã kết thúc", { exact: false })).toBeVisible({ timeout: 30000 });
    await expect(card.getByText("Hoàn thành: 3")).toBeVisible();
    await expect(card.getByText("Phát hiện đúng:", { exact: false })).toBeVisible();
    await adminPage.getByRole("button", { name: "Tạo đợt mới" }).click();
    await expect(card).toBeVisible();
    const [persisted] = await sql`select status from security_drill_runs where id = ${id}`;
    expect(persisted.status).toBe("completed");
    for (const [page, path] of [[adminPage, "/admin/security-drills"], [analystPage, "/analyst/security"]] as const) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
    }
  } finally { await Promise.all([admin.close(), analyst.close(), sql.end()]); }
});
