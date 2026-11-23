import { describe, it, expect } from "vitest";
import { verifyVerbatimExcerpt, compareDigitReadings } from "../lib/ai/verify";

describe("Kiểm tra xác định (Verify)", () => {
  it("Excerpt không nguyên văn trong văn bản gốc bị loại bỏ", () => {
    const fullText = "Đối tượng yêu cầu chuyển 50,000,000 VND vào tài khoản DEMO-ACC-0012";
    expect(verifyVerbatimExcerpt(fullText, "chuyển 50,000,000 VND")).toBe(true);
    expect(verifyVerbatimExcerpt(fullText, "yêu cầu nộp tiền thế chân")).toBe(false);
  });

  it("Hai lần đọc chữ số bị lệch phải phát hiện để yêu cầu xác nhận", () => {
    expect(compareDigitReadings("123456789", "123456789")).toBe(true);
    expect(compareDigitReadings("123456789", "123456780")).toBe(false);
  });
});
