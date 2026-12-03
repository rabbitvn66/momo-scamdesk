import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { extractClientIp } from "@/lib/http/ip";

/**
 * @file security-client-ip-consistency.test.ts
 * @description Regression cho TASK 038: một IP client phải được lấy theo cùng một chính sách.
 * Trước đây precheck, precheck/refer và alerts tự lấy phần tử đầu của x-forwarded-for,
 * client có thể giả mạo header để né rate limit và tiêu hạn mức AI.
 */

function headersOf(map: Record<string, string>) {
  const lower = new Map(Object.entries(map).map(([k, v]) => [k.toLowerCase(), v]));
  return { get: (name: string) => lower.get(name.toLowerCase()) ?? null };
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (name === "route.ts") out.push(full);
  }
  return out;
}

describe("client IP extraction consistency", () => {
  it("prefers the platform-set Vercel IP over a client-supplied X-Forwarded-For", () => {
    const headers = headersOf({
      "x-vercel-forwarded-for": "203.0.113.7",
      "x-forwarded-for": "198.51.100.99",
    });
    expect(extractClientIp(headers, "unknown")).toBe("203.0.113.7");
  });

  it("ignores malformed header values and falls back safely", () => {
    const headers = headersOf({ "x-forwarded-for": "not-an-ip, <script>" });
    expect(extractClientIp(headers, "unknown")).toBe("unknown");
  });

  it("no API route reads x-forwarded-for or x-real-ip directly", () => {
    const apiRoot = join(process.cwd(), "src", "app", "api");
    const offenders = walk(apiRoot).filter((file) => {
      const source = readFileSync(file, "utf8");
      return /headers\.get\(\s*["'](x-forwarded-for|x-real-ip)["']\s*\)/.test(source);
    });
    expect(offenders).toEqual([]);
  });
});
