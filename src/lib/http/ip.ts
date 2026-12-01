import { isIP } from "node:net";

/**
 * @file ip.ts
 * @description Helper chuẩn hóa trích xuất địa chỉ IP client cho HTTP request và Next.js headers.
 * Thống nhất logic trích xuất IP giữa API routes và AI adapter.
 *
 * Giả định: Khi chạy trên Vercel, các header như `x-vercel-forwarded-for` và `x-real-ip`
 * do nền tảng đặt; ở môi trường khác chúng do client điều khiển được, nên rate limit theo IP
 * chỉ là biện pháp làm chậm.
 */

export interface HeaderSource {
  get(name: string): string | null | undefined;
}

function normalizeValidIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return isIP(trimmed) !== 0 ? trimmed : null;
}

/**
 * Trích xuất IP client theo thứ tự ưu tiên:
 * 1. `x-vercel-forwarded-for`
 * 2. `x-real-ip`
 * 3. Phần tử đầu tiên của `x-forwarded-for`
 * 4. `fallback`
 */
export function extractClientIp(
  headers: HeaderSource | null | undefined,
  fallback = "unknown"
): string {
  if (!headers) return fallback;

  const vercelIp = normalizeValidIp(headers.get("x-vercel-forwarded-for"));
  if (vercelIp) return vercelIp;

  const realIp = normalizeValidIp(headers.get("x-real-ip"));
  if (realIp) return realIp;

  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = normalizeValidIp(forwardedFor.split(",")[0]);
    if (firstIp) return firstIp;
  }

  return fallback;
}
