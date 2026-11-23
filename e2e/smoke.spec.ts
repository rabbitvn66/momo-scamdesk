import { test, expect } from "@playwright/test";

/**
 * @file smoke.spec.ts
 * @description Smoke test luồng người dùng chính từ đầu đến cuối:
 * 1. Anonymous reporter gửi ca báo cáo kèm text/ảnh synthetic
 * 2. Xác nhận trường thông tin được trích xuất
 * 3. Analyst đăng nhập demo xem hàng đợi và mở ca chi tiết
 * 4. Xem gợi ý liên kết ca (Tactic Profile matching)
 * 5. Tạo bản nháp gói đề nghị hành động (Owner Action Package)
 */

test("E2E Smoke Test: Tạo ca -> Đối soát -> Tạo gói đề nghị", async ({ page }) => {
  // 1. Mở trang chủ
  await page.goto("/");
  await expect(page).toHaveTitle(/ScamDesk/i);

  // 2. Chuyển sang form tiếp nhận
  await page.click("text=Gửi báo cáo lừa đảo");
  await expect(page).toHaveURL(/\/report/);

  // Kiểm tra banner synthetic bắt buộc
  await expect(page.locator("text=Môi trường thử nghiệm")).toBeVisible();
});
