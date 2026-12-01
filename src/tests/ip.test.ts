import { describe, expect, it } from "vitest";
import { extractClientIp } from "@/lib/http/ip";

describe("extractClientIp (S4)", () => {
  it("ưu tiên x-vercel-forwarded-for trước x-real-ip và x-forwarded-for", () => {
    const headers = new Headers({
      "x-forwarded-for": "1.1.1.1, 2.2.2.2",
      "x-real-ip": "3.3.3.3",
      "x-vercel-forwarded-for": "4.4.4.4",
    });
    expect(extractClientIp(headers, "unknown")).toBe("4.4.4.4");
  });

  it("ưu tiên x-real-ip khi không có x-vercel-forwarded-for", () => {
    const headers = new Headers({
      "x-forwarded-for": "1.1.1.1",
      "x-real-ip": "3.3.3.3",
    });
    expect(extractClientIp(headers, "unknown")).toBe("3.3.3.3");
  });

  it("lấy phần tử đầu của x-forwarded-for nếu hợp lệ", () => {
    const headers = new Headers({
      "x-forwarded-for": " 2001:db8::1 , 10.0.0.1 ",
    });
    expect(extractClientIp(headers, "unknown")).toBe("2001:db8::1");
  });

  it("bỏ qua giá trị rác và dùng fallback khi không có IP hợp lệ", () => {
    const headers = new Headers({
      "x-vercel-forwarded-for": "not-an-ip",
      "x-real-ip": "spoofed;drop",
      "x-forwarded-for": "999.999.999.999",
    });
    expect(extractClientIp(headers, "127.0.0.1")).toBe("127.0.0.1");
  });
});
