import { describe, expect, it } from "vitest";
import {
  detectSecretLikeContent,
  sanitizeReportText,
  SecurityReportInputSchema,
} from "@/lib/security/report-input";

describe("security report input sanitization & secret detection", () => {
  it("sanitizeReportText loại ký tự điều khiển, chuẩn hóa khoảng trắng và cắt 1000 ký tự", () => {
    const raw = "  Hello\x00\x07   world\n\tline2  " + "a".repeat(1200);
    const clean = sanitizeReportText(raw);
    expect(clean).not.toContain("\x00");
    expect(clean).not.toContain("\x07");
    expect(clean.startsWith("Hello world\n\tline2")).toBe(true);
    expect(clean.length).toBe(1000);
  });

  it("detectSecretLikeContent phát hiện chuỗi giống bí mật (giả lập)", () => {
    expect(detectSecretLikeContent("Key AIzaSyDummyFakeKey12345678901234567890")).toContain(
      "google_api_key"
    );
    expect(
      detectSecretLikeContent("Token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3OCJ9.abcDEF123456")
    ).toContain("jwt_token");
    expect(detectSecretLikeContent("-----BEGIN PRIVATE KEY-----")).toContain(
      "pem_private_key"
    );
    expect(detectSecretLikeContent("password=MyFakePassword123!")).toContain(
      "password_assignment"
    );
    expect(detectSecretLikeContent("postgres://user:pass@localhost:5432/db")).toContain(
      "postgres_connection_string"
    );
  });

  it("detectSecretLikeContent không dương tính giả với mô tả bình thường có từ mật khẩu", () => {
    expect(
      detectSecretLikeContent(
        "Trang đăng nhập cho phép thử sai mật khẩu nhiều lần mà chưa thấy cảnh báo."
      )
    ).toEqual([]);
  });

  it("Zod kiểm tra enum, độ dài và honeypot", () => {
    expect(
      SecurityReportInputSchema.safeParse({
        category: "vulnerability",
        area: "precheck",
        reporter_severity: "medium",
        description: "Mô tả hợp lệ dài hơn hai mươi ký tự để kiểm tra.",
        website: "",
      }).success
    ).toBe(true);

    expect(
      SecurityReportInputSchema.safeParse({
        category: "vulnerability",
        area: "precheck",
        reporter_severity: "medium",
        description: "Quá ngắn",
      }).success
    ).toBe(false);
  });
});
