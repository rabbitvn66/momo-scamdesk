import { db } from "./db/client";
import { rateLimits } from "./db/schema";
import { sql } from "drizzle-orm";

/**
 * @file ratelimit.ts
 * @description Giới hạn tần suất gọi API theo hash IP lưu trực tiếp trong bảng rate_limits (W3).
 * Phù hợp với môi trường serverless không giữ state trong RAM.
 */

export async function checkRateLimit(ipHash: string, maxCallsPerHour = 20): Promise<{ allowed: boolean; remaining: number }> {
  // Làm tròn thời gian đến đầu giờ hiện tại
  const now = new Date();
  const windowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), 0, 0);

  // TODO: Insert/Update vào rateLimits và kiểm tra count
  return { allowed: true, remaining: maxCallsPerHour - 1 };
}
