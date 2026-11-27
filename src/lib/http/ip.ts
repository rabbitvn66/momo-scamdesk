/**
 * @file ip.ts
 * @description Helper chuẩn hóa trích xuất địa chỉ IP client cho HTTP request và Next.js headers.
 * Thống nhất logic trích xuất IP giữa API routes và AI adapter.
 */

export interface HeaderSource {
  get(name: string): string | null | undefined;
}

/**
 * Trích xuất IP client từ Headers / Request headers:
 * 1. Phần tử đầu tiên trong `x-forwarded-for` (ngăn IP spoofing từ chuỗi proxy phía sau).
 * 2. Header `x-real-ip`.
 * 3. Fallback mặc định: fallbackValue hoặc "unknown" / "127.0.0.1".
 */
export function extractClientIp(
  headers: HeaderSource | null | undefined,
  fallback = "unknown"
): string {
  if (!headers) return fallback;

  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }

  const realIp = headers.get("x-real-ip");
  if (realIp && realIp.trim()) {
    return realIp.trim();
  }

  return fallback;
}
