import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

describe("next.config.ts security headers (S3)", () => {
  it("tắt X-Powered-By và cấu hình đủ security headers", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(typeof nextConfig.headers).toBe("function");

    const rules = await nextConfig.headers!();
    const globalRule = rules.find((r) => r.source === "/:path*");
    expect(globalRule).toBeDefined();

    const headerMap = new Map(
      globalRule!.headers.map((h) => [h.key.toLowerCase(), h.value])
    );
    expect(headerMap.get("x-content-type-options")).toBe("nosniff");
    expect(headerMap.get("x-frame-options")).toBe("DENY");
    expect(headerMap.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(headerMap.get("permissions-policy")).toContain("camera=()");
    expect(headerMap.get("strict-transport-security")).toContain("max-age=63072000");
    expect(headerMap.get("cross-origin-opener-policy")).toBe("same-origin");

    const csp = headerMap.get("content-security-policy") ?? "";
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("script-src");
    expect(headerMap.has("cache-control")).toBe(false);

    const analystRule = rules.find((r) => r.source === "/analyst/:path*");
    const authRule = rules.find((r) => r.source === "/api/auth/:path*");
    expect(analystRule?.headers.some((h) => h.key === "Cache-Control" && h.value === "no-store")).toBe(true);
    expect(authRule?.headers.some((h) => h.key === "Cache-Control" && h.value === "no-store")).toBe(true);
  });
});
