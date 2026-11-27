import crypto from "crypto";
import { sql } from "drizzle-orm";
import { db } from "./db/client";
import { getSessionSecret } from "./config/env";

/**
 * @file ratelimit.ts
 * @description Giới hạn tần suất gọi API theo hash IP lưu trực tiếp trong bảng rate_limits (W3, TI-03).
 * Phù hợp với môi trường serverless không giữ state trong RAM.
 */

/**
 * Hàm thuần tính toán cửa sổ tròn giờ và thời điểm reset (1 giờ sau).
 */
export function calculateWindow(now: Date = new Date()): { windowStart: Date; resetAt: Date } {
  const windowStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    now.getHours(),
    0,
    0,
    0
  );
  const resetAt = new Date(windowStart.getTime() + 60 * 60 * 1000);
  return { windowStart, resetAt };
}

/**
 * Băm IP có muối bằng HMAC-SHA256 hoặc SHA256(salt + ip).
 * Đảm bảo:
 * - Không lưu hay làm lộ IP thô.
 * - Ổn định với cùng IP.
 * - Khác nhau giữa các IP khác nhau.
 */
export function hashIp(ip: string, secret?: string): string {
  const salt = secret || getSessionSecret();
  return crypto.createHmac("sha256", salt).update(ip.trim()).digest("hex");
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
}

/**
 * Kiểm tra và tăng lượt gọi cho ipHash trong cửa sổ 1 giờ hiện tại.
 * Thực hiện bằng câu lệnh UPSERT nguyên tử (atomic) trên bảng rate_limits:
 * 
 * INSERT INTO rate_limits ("key", "window_start", "count")
 * VALUES ($1, $2, 1)
 * ON CONFLICT ("key", "window_start")
 * DO UPDATE SET "count" = rate_limits."count" + 1
 * RETURNING "count";
 */
export async function checkRateLimit(
  ipHash: string,
  maxCallsPerHour?: number
): Promise<RateLimitResult> {
  const limit = maxCallsPerHour !== undefined && maxCallsPerHour > 0
    ? maxCallsPerHour
    : Number(process.env.RATE_LIMIT_PER_HOUR) || 20;

  const now = new Date();
  const { windowStart, resetAt } = calculateWindow(now);

  try {
    // Upsert nguyên tử trên bảng rate_limits
    const result = await db.execute<{ count: number }>(sql`
      INSERT INTO rate_limits ("key", "window_start", "count")
      VALUES (${ipHash}, ${windowStart.toISOString()}, 1)
      ON CONFLICT ("key", "window_start")
      DO UPDATE SET "count" = rate_limits."count" + 1
      RETURNING "count";
    `);

    // Hàng kết quả trả về từ postgres-js / drizzle-orm
    const rows = Array.from(result);
    const currentCount = rows[0]?.count ?? 1;

    const allowed = currentCount <= limit;
    const remaining = Math.max(0, limit - currentCount);

    return {
      allowed,
      remaining,
      resetAt,
    };
  } catch (error) {
    console.error("[RateLimit DB Error]:", error);
    // Khi DB lỗi tạm thời, degraded an toàn để không chặn hoàn toàn người dùng
    return {
      allowed: true,
      remaining: 1,
      resetAt,
    };
  }
}
