import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { calculateWindow } from "@/lib/ratelimit";

export const LOGIN_MAX_FAILURES_PER_HOUR = 8;

export interface LoginThrottleCheckResult {
  allowed: boolean;
  retryAfterSeconds: number;
  dbError: boolean;
}

/**
 * Kiểm tra số lần đăng nhập thất bại theo IP băm trong cửa sổ 1 giờ hiện tại.
 * Không tăng bộ đếm khi kiểm tra. Fail-closed khi DB lỗi.
 */
export async function checkLoginThrottle(
  ipHash: string,
  roleScope: "staff" | "user" = "staff"
): Promise<LoginThrottleCheckResult> {
  const now = new Date();
  const { windowStart, resetAt } = calculateWindow(now);
  const key = `login_fail:${roleScope}:${ipHash}`;

  try {
    const result = await db.execute<{ count: number }>(sql`
      SELECT "count" FROM rate_limits
      WHERE "key" = ${key} AND "window_start" = ${windowStart.toISOString()}
      LIMIT 1;
    `);
    const rows = Array.from(result);
    const currentCount = Number(rows[0]?.count ?? 0);
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((resetAt.getTime() - now.getTime()) / 1000)
    );

    return {
      allowed: currentCount < LOGIN_MAX_FAILURES_PER_HOUR,
      retryAfterSeconds,
      dbError: false,
    };
  } catch (error) {
    console.error("[Login Throttle Check Error]:", error);
    return {
      allowed: false,
      retryAfterSeconds: 60,
      dbError: true,
    };
  }
}

/**
 * Ghi nhận một lần đăng nhập thất bại cho IP băm.
 */
export async function recordLoginFailure(
  ipHash: string,
  roleScope: "staff" | "user" = "staff"
): Promise<void> {
  const now = new Date();
  const { windowStart } = calculateWindow(now);
  const key = `login_fail:${roleScope}:${ipHash}`;

  try {
    await db.execute(sql`
      INSERT INTO rate_limits ("key", "window_start", "count")
      VALUES (${key}, ${windowStart.toISOString()}, 1)
      ON CONFLICT ("key", "window_start")
      DO UPDATE SET "count" = rate_limits."count" + 1;
    `);
  } catch (error) {
    console.error("[Login Throttle Record Error]:", error);
  }
}
