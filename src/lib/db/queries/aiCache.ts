import { and, eq, sql } from "drizzle-orm";
import { db } from "../client";
import { aiCache, rateLimits, auditEvents } from "../schema";

/**
 * @file aiCache.ts
 * @description Truy vấn Drizzle cho bảng ai_cache, rate_limits (atomic quota) và audit_events (usage).
 */

/**
 * Lấy dữ liệu cache theo key và prompt_version.
 */
export async function getAiCacheEntry(
  key: string,
  promptVersion: string,
): Promise<unknown | null> {
  const rows = await db
    .select({ response: aiCache.response })
    .from(aiCache)
    .where(and(eq(aiCache.key, key), eq(aiCache.prompt_version, promptVersion)))
    .limit(1);

  if (rows.length === 0) return null;
  return rows[0]?.response ?? null;
}

/**
 * Lưu dữ liệu cache (upsert) theo key và prompt_version.
 */
export async function setAiCacheEntry(
  key: string,
  promptVersion: string,
  response: unknown,
): Promise<void> {
  await db
    .insert(aiCache)
    .values({
      key,
      prompt_version: promptVersion,
      response: response as Record<string, unknown>,
    })
    .onConflictDoUpdate({
      target: aiCache.key,
      set: {
        response: response as Record<string, unknown>,
        prompt_version: promptVersion,
      },
    });
}

/**
 * Atomic rate limit: kiểm tra và tăng số lượng gọi trong cùng 1 thao tác DB.
 */
export async function incrementAndCheckRateLimit(
  key: string,
  windowStart: Date,
  limit: number,
): Promise<{ allowed: boolean; count: number }> {
  const result = await db
    .insert(rateLimits)
    .values({
      key,
      window_start: windowStart,
      count: 1,
    })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.window_start],
      set: {
        count: sql`${rateLimits.count} + 1`,
      },
    })
    .returning({ count: rateLimits.count });

  const currentCount = result[0]?.count ?? 1;
  return {
    allowed: currentCount <= limit,
    count: currentCount,
  };
}

/**
 * Ghi log kiểm toán sử dụng AI vào audit_events (chỉ lưu thống kê, không lưu văn bản thô hay ảnh).
 */
export async function logAiUsageEvent(
  detail: Record<string, unknown>,
  targetId: string = "ai_task",
): Promise<void> {
  await db.insert(auditEvents).values({
    actor: "ai",
    action: targetId.startsWith("drill_blue_") ? "drill_blue_evaluated" : targetId === "drill_red_generation" ? "drill_red_generated"
      : targetId === "training_feedback" || targetId === "persona" ? "drill_feedback_generated" : "llm_generate",
    target_type: "ai_task",
    target_id: targetId,
    detail,
  });
}
