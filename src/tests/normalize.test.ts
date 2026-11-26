import { describe, it, expect } from "vitest";
import {
  normalizeAccount,
  normalizePhone,
  normalizeDomain,
  normalizeEntityValue,
  maskIdentifier,
} from "../lib/matching/normalize";

describe("Deterministic Normalization (normalize.ts)", () => {
  describe("Vietnamese Phone Numbers", () => {
    it("Chuẩn hóa các định dạng số điện thoại di động Việt Nam phổ biến", () => {
      expect(normalizePhone("0912345678")).toBe("0912345678");
      expect(normalizePhone("+84 912 345 678")).toBe("0912345678");
      expect(normalizePhone("+84912345678")).toBe("0912345678");
      expect(normalizePhone("84912345678")).toBe("0912345678");
      expect(normalizePhone("091-234-5678")).toBe("0912345678");
      expect(normalizePhone("091.234.5678")).toBe("0912345678");
      expect(normalizePhone("(091) 234 5678")).toBe("0912345678");
      expect(normalizePhone("0389998888")).toBe("0389998888");
      expect(normalizePhone("0701234567")).toBe("0701234567");
      expect(normalizePhone("0861234567")).toBe("0861234567");
    });

    it("Từ chối các số điện thoại không hợp lệ (không biến chuỗi rác thành số hợp lệ)", () => {
      expect(normalizePhone("")).toBe("");
      expect(normalizePhone("   ")).toBe("");
      expect(normalizePhone("12345")).toBe(""); // quá ngắn
      expect(normalizePhone("0912345678999")).toBe(""); // quá dài (13 số)
      expect(normalizePhone("0112345678")).toBe(""); // đầu số không tồn tại
      expect(normalizePhone("abcdefghij")).toBe(""); // chữ cái
      expect(normalizePhone("0912abc678")).toBe(""); // lẫn chữ
    });
  });

  describe("Bank Account Identifiers", () => {
    it("Chuẩn hóa số tài khoản ngân hàng thông thường và synthetic", () => {
      expect(normalizeAccount("123456789012")).toBe("123456789012");
      expect(normalizeAccount("123.456.7890")).toBe("1234567890");
      expect(normalizeAccount("123-456-7890")).toBe("1234567890");
      expect(normalizeAccount(" 9876543210 ")).toBe("9876543210");
      expect(normalizeAccount("DEMO-ACC-0012")).toBe("DEMO-ACC-0012");
      expect(normalizeAccount("demo-acc-0099")).toBe("DEMO-ACC-0099");
    });

    it("Từ chối số tài khoản không hợp lệ", () => {
      expect(normalizeAccount("")).toBe("");
      expect(normalizeAccount("   ")).toBe("");
      expect(normalizeAccount("123")).toBe(""); // Quá ngắn (< 6 ký tự)
      expect(normalizeAccount("---...---")).toBe(""); // Chỉ toàn ký tự phân cách
      expect(normalizeAccount("ACC#@!$%^&*")).toBe(""); // Chứa ký tự đặc biệt cấm
    });
  });

  describe("Domain & URL Normalization", () => {
    it("Chuẩn hóa các dạng URL và tên miền", () => {
      expect(normalizeDomain("example.com")).toBe("example.com");
      expect(normalizeDomain("https://example.com")).toBe("example.com");
      expect(normalizeDomain("http://www.example.com/login")).toBe("example.com");
      expect(normalizeDomain("https://sub.domain.example/path?query=1#hash")).toBe("sub.domain.example");
      expect(normalizeDomain("kiemtra-hoso.example")).toBe("kiemtra-hoso.example");
      expect(normalizeDomain("WWW.MOMO-DEMO.EXAMPLE")).toBe("momo-demo.example");
    });

    it("Từ chối URL / domain không hợp lệ", () => {
      expect(normalizeDomain("")).toBe("");
      expect(normalizeDomain("   ")).toBe("");
      expect(normalizeDomain("not-a-domain")).toBe(""); // Không có dấu chấm TLD
      expect(normalizeDomain("http://")).toBe("");
      expect(normalizeDomain("https://.invalid..com")).toBe("");
    });
  });

  describe("normalizeEntityValue Multi-type helper", () => {
    it("Xử lý đúng theo từng entity type và giữ raw tách biệt với normalized", () => {
      const phoneRes = normalizeEntityValue("phone", "+84 912 345 678");
      expect(phoneRes.isValid).toBe(true);
      expect(phoneRes.raw).toBe("+84 912 345 678");
      expect(phoneRes.normalized).toBe("0912345678");

      const invalidAccount = normalizeEntityValue("account", "12");
      expect(invalidAccount.isValid).toBe(false);
      expect(invalidAccount.raw).toBe("12");
      expect(invalidAccount.normalized).toBe("12");

      const validDomain = normalizeEntityValue("domain", "https://www.test.example/abc");
      expect(validDomain.isValid).toBe(true);
      expect(validDomain.normalized).toBe("test.example");
    });

    it("Không nhầm lẫn giữa các kiểu identifier khác nhau khi normalized string giống nhau", () => {
      const phone = normalizeEntityValue("phone", "0912345678");
      const account = normalizeEntityValue("account", "0912345678");
      expect(phone.normalized).toBe(account.normalized);
      // Bản chất kiểu định danh khác nhau:
      expect(phone.type).toBe("phone");
      expect(account.type).toBe("account");
    });
  });

  describe("Mask Identifier", () => {
    it("Che một phần số tài khoản / điện thoại", () => {
      // 10 ký tự: partLen = floor(10/3) = 3 -> start 3 ký tự, end 3 ký tự -> "091***678"
      expect(maskIdentifier("0912345678")).toBe("091***678");
      expect(maskIdentifier("DEMO-ACC-0012")).toBe("DEMO***0012");
      expect(maskIdentifier("123")).toBe("****");
      expect(maskIdentifier("")).toBe("****");
    });
  });
});
