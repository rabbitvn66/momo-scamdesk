import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  analyzeUrl,
  confirmedHostCandidates,
  defang,
  extractUrls,
} from "@/lib/precheck/url-check";
import { scorePrecheck } from "@/lib/precheck/score";
import type { PrecheckInput } from "@/lib/precheck/types";

const baseInput: PrecheckInput = {
  recipient: "DEMO-PHONE-0001",
  amount_vnd: 100_000,
  memo: "Tien an",
  context: {
    first_time_recipient: false,
    typical_amount_vnd: 100_000,
    guided_by_third_party: false,
  },
};

describe("precheck URL analysis (url-check.ts)", () => {
  it("không import mô-đun mạng (chống SSRF)", () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "src/lib/precheck/url-check.ts"),
      "utf8"
    );
    expect(src).not.toMatch(/from\s+["'](?:node:)?(?:http|https|dns|net|tls)["']/);
    expect(src).not.toMatch(/\bfetch\s*\(/);
  });

  it("phân tích IPv4, IP thập phân, hex, IPv6", () => {
    expect(analyzeUrl("http://192.0.2.1/login")?.signals).toContain("url_ip_host");
    expect(analyzeUrl("http://3232235777/login")?.signals).toContain("url_ip_host");
    expect(analyzeUrl("http://0xC0A80001/login")?.signals).toContain("url_ip_host");
    expect(analyzeUrl("http://[::1]:8080/login")?.signals).toEqual(
      expect.arrayContaining(["url_ip_host", "url_not_https", "url_nonstandard_port"])
    );
  });

  it("phát hiện punycode và IDN Unicode", () => {
    expect(analyzeUrl("https://xn--b1agh1a.example")?.signals).toContain("url_punycode");
    expect(analyzeUrl("https://пример.example")?.signals).toContain("url_punycode");
  });

  it("xử lý an toàn userinfo@host và dấu backslash", () => {
    const u = analyzeUrl("https://doi-soat.example@evil.example/path");
    expect(u?.host).toBe("evil.example");
    expect(u?.signals).toContain("url_userinfo");

    const b = analyzeUrl("http://evil.example\\@good.example");
    expect(b?.host).toBe("evil.example");
  });

  it("chuẩn hóa chữ hoa, dấu chấm cuối, cổng 443/8080", () => {
    const u = analyzeUrl("HTTPS://KIEMTRA.EXAMPLE.:443/");
    expect(u?.host).toBe("kiemtra.example");
    expect(u?.signals).not.toContain("url_nonstandard_port");
    expect(u?.signals).not.toContain("url_not_https");

    const u8080 = analyzeUrl("https://kiemtra.example:8080/");
    expect(u8080?.signals).toContain("url_nonstandard_port");
  });

  it("trả null cho scheme nguy hiểm, rác, quá dài, rỗng", () => {
    expect(analyzeUrl("javascript:alert(1)")).toBeNull();
    expect(analyzeUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(analyzeUrl("file:///etc/passwd")).toBeNull();
    expect(analyzeUrl("not a url")).toBeNull();
    expect(analyzeUrl("")).toBeNull();
    expect(analyzeUrl("https://a.example/" + "a".repeat(500))).toBeNull();
  });

  it("extractUrls lấy tối đa 3 URL, bỏ tên miền trần", () => {
    const memo =
      "Vao kiemtra-hoso.example hoac https://a.example, http://b.example. www.c.example/x https://d.example";
    const urls = extractUrls(memo);
    expect(urls).toEqual([
      "https://a.example",
      "http://b.example",
      "https://www.c.example/x",
    ]);
  });

  it("confirmedHostCandidates khớp tên miền con, không khớp tên miền cha hay hậu tố giả", () => {
    const subCandidates = confirmedHostCandidates("login.kiemtra-hoso.example");
    expect(subCandidates).toContain("kiemtra-hoso.example");

    const parentCandidates = confirmedHostCandidates("example");
    expect(parentCandidates).not.toContain("kiemtra-hoso.example");

    const fakeSuffix = confirmedHostCandidates("xkiemtra-hoso.example");
    expect(fakeSuffix).not.toContain("kiemtra-hoso.example");
  });

  it("defang thay dấu chấm bằng [.]", () => {
    expect(defang("evil.example")).toBe("evil[.]example");
  });
});

describe("precheck URL scoring", () => {
  it("chặn trần +40 cho tín hiệu kỹ thuật URL -> tối đa medium", () => {
    const finding = analyzeUrl(
      "http://user@xn--bcher-kva.example:8080/login"
    )!;
    const res = scorePrecheck(
      baseInput,
      { available: true, matched: false },
      [finding],
      { available: true, matched: false }
    );
    expect(res.score).toBeLessThanOrEqual(40);
    expect(res.level).toBe("medium");
  });

  it("url_confirmed_indicator ép mức high", () => {
    const finding = analyzeUrl("https://kiemtra-hoso.example")!;
    const res = scorePrecheck(
      baseInput,
      { available: true, matched: false },
      [finding],
      { available: true, matched: true, scenario_family: "police_impersonation" }
    );
    expect(res.level).toBe("high");
    expect(res.score).toBeGreaterThanOrEqual(100);
    expect(res.url_findings?.[0]?.host_defanged).toBe("kiemtra-hoso[.]example");
  });
});
