import { expect, test } from "@playwright/test";
import { addLocalAnalystSession } from "./analyst-session";

test("@mock security report submits minimal incident data and focuses its reference", async ({ page, baseURL }) => {
  test.skip(Boolean(process.env.BASE_URL), "Local Analyst UI fixture only.");
  await addLocalAnalystSession(page.context(), baseURL!);
  await page.route("**/api/security/reports", route => {
    const body: Record<string, unknown> = route.request().postDataJSON();
    expect(body.category).toBe("suspicious_activity");
    expect(body.website).toBe("");
    expect(body).not.toHaveProperty("email");
    return route.fulfill({ status: 201, json: { reference: "DEMO-SEC-0001" } });
  });
  await page.goto("/security-report");
  await page.getByLabel("Loại sự cố").selectOption("suspicious_activity");
  await page.getByLabel("Mô tả sự cố", { exact: false }).fill("Khi thử dữ liệu giả, trang trả thông báo lỗi lặp lại sau khi gửi yêu cầu.");
  await page.getByRole("button", { name: "Gửi báo cáo sự cố", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("DEMO-SEC-0001");
  await expect(page.getByRole("status")).toContainText("không có phản hồi tự động hay cam kết xử lý");
  await expect(page.getByRole("status")).toBeFocused();
  await expect(page.getByLabel("Mô tả sự cố", { exact: false })).toHaveValue("");
});

test("@mock security report preserves input and permits retry after a network failure", async ({ page, baseURL }) => {
  test.skip(Boolean(process.env.BASE_URL), "Local Analyst UI fixture only.");
  await addLocalAnalystSession(page.context(), baseURL!);
  await page.route("**/api/security/reports", route => route.abort("internetdisconnected"));
  await page.goto("/security-report");
  const text = "Mô tả sự cố thử nghiệm bằng dữ liệu hoàn toàn giả lập.";
  await page.getByLabel("Mô tả sự cố", { exact: false }).fill(text);
  await page.getByRole("button", { name: "Gửi báo cáo sự cố", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: /Không thể kết nối/ })).toBeVisible();
  await expect(page.getByLabel("Mô tả sự cố", { exact: false })).toHaveValue(text);
  await expect(page.getByRole("button", { name: "Gửi báo cáo sự cố", exact: true })).toBeEnabled();
});
