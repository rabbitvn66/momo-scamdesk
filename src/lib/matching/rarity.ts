import { db } from "../db/client";
import { cases } from "../db/schema";
import { sql, inArray } from "drizzle-orm";
import { TacticProfile } from "../ai/schemas/tactic-profile";
import { ENUM_FIELDS, EnumField } from "./fields";

/**
 * @file rarity.ts
 * @description Tính trọng số độ hiếm (rarity) theo docs/06_ai_design.md mục 5.4:
 * rarity_f = ln((N + 1) / (count(value_f) + 1)) với trường enum
 * rarity_f = 1 với trường văn bản tự do
 * N = số ca có tactic_profile trong kho
 * count = số ca có CÙNG giá trị đó ở trường đó
 */

/**
 * Hàm thuần tính toán độ hiếm từ N và count:
 * - Bảo đảm rarity >= 0
 * - N = 0 hoặc count >= N: không lỗi, trả về 0 (hoặc giá trị hợp lệ >= 0)
 */
export function calculateRarityValue(count: number, N: number): number {
  if (N <= 0 || count < 0) return 0;
  // Khi count > N (ví dụ ca mới chưa commit vào N), chặn dưới count = N
  const effectiveCount = Math.min(count, N);
  const ratio = (N + 1) / (effectiveCount + 1);
  const rarity = Math.log(ratio);
  return Math.max(0, Number(rarity.toFixed(4)));
}

/**
 * Hàm thuần xây dựng map rarity cho các trường enum khi biết N và số đếm từng giá trị chung.
 * Các trường không có trong countMap hoặc không phải enum thì mặc định = 1.0.
 */
export function buildRarityMap(
  fieldCounts: Partial<Record<EnumField, number>>,
  N: number
): Record<string, number> {
  const rarityMap: Record<string, number> = {};

  for (const field of ENUM_FIELDS) {
    const count = fieldCounts[field];
    if (count !== undefined && N > 0) {
      rarityMap[field] = calculateRarityValue(count, N);
    } else {
      rarityMap[field] = 1.0;
    }
  }

  // 4 trường văn bản tự do luôn có rarity = 1.0
  rarityMap["scenario_steps"] = 1.0;
  rarityMap["distinctive_markers"] = 1.0;
  rarityMap["url_pattern"] = 1.0;
  rarityMap["impersonated_organization"] = 1.0;

  return rarityMap;
}

/**
 * Đếm số ca có tactic_profile (N) và số ca có cùng giá trị với ca đang xét cho các trường enum.
 * Chỉ tính các ca đã được xác nhận (ready, in_progress, closed).
 */
export async function getEnumRarityCounts(
  targetProfile: TacticProfile
): Promise<{ N: number; counts: Partial<Record<EnumField, number>> }> {
  try {
    const validStatuses = ["ready", "in_progress", "closed"] as const;

    // 1. Đếm N: tổng số ca có tactic_profile trong trạng thái hợp lệ
    const nResult = await db
      .select({ count: sql<number>`count(*)`.mapWith(Number) })
      .from(cases)
      .where(sql`${cases.tactic_profile} IS NOT NULL AND ${inArray(cases.status, validStatuses)}`);

    const N = nResult[0]?.count ?? 0;
    if (N === 0) {
      return { N: 0, counts: {} };
    }

    // 2. Với từng trường enum có giá trị trong targetProfile, đếm số ca có cùng giá trị trong JSONB
    const counts: Partial<Record<EnumField, number>> = {};

    for (const field of ENUM_FIELDS) {
      const val = targetProfile[field]?.value;
      if (typeof val === "string" && val.length > 0) {
        const countResult = await db
          .select({ count: sql<number>`count(*)`.mapWith(Number) })
          .from(cases)
          .where(
            sql`${inArray(cases.status, validStatuses)}
              AND ${cases.tactic_profile}->${field}->>'value' = ${val}`
          );
        counts[field] = countResult[0]?.count ?? 0;
      }
    }

    return { N, counts };
  } catch (error) {
    console.error("[getEnumRarityCounts Error]:", error);
    return { N: 0, counts: {} };
  }
}
