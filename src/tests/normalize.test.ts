import { describe, it, expect } from "vitest";
import { normalizeAccount, normalizePhone, normalizeDomain } from "../lib/matching/normalize";

describe("Định danh chuẩn hóa (Normalize)", () => {
  it("Chuẩn hóa số tài khoản ngân hàng", () => {
    expect(normalizeAccount(" demo-acc-0012 ")).toBe("DEMO-ACC-0012");
    expect(normalizeAccount("123.456.789")).toBe("123456789");
  });

  it("Chuẩn hóa số điện thoại về định dạng 0...", () => {
    expect(normalizePhone("+84 912 345 678")).toBe("0912345678");
    expect(normalizePhone("84912345678")).toBe("0912345678");
    expect(normalizePhone("0912345678")).toBe("0912345678");
  });

  it("Chuẩn hóa domain và loại bỏ www", () => {
    expect(normalizeDomain("https://www.kiemtra-hoso.example/login")).toBe("kiemtra-hoso.example");
    expect(normalizeDomain("dichvucong-xacthuc.example")).toBe("dichvucong-xacthuc.example");
  });
});
