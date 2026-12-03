import { db } from "../db/client";
import { cases } from "../db/schema";
import { sql, inArray, and, isNotNull } from "drizzle-orm";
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

/** Isolated synthetic corpus. No operational case query is made by drill evaluation. */
export function buildSyntheticRarityMap(target: TacticProfile, corpus: readonly TacticProfile[]): Record<string, number> {
  const counts: Partial<Record<EnumField, number>> = {};
  for (const field of ENUM_FIELDS) {
    const value = target[field]?.value;
    if (value !== null && value !== undefined) {
      counts[field] = corpus.filter(profile => profile[field]?.value === value).length;
    }
  }
  return buildRarityMap(counts, corpus.length);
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

    // One aggregate snapshot keeps N and all field counts consistent while avoiding a query per enum.
    const value = (field: EnumField) => targetProfile[field]?.value ?? null;
    const [row] = await db.select({
      N: sql<number>`count(*)`.mapWith(Number),
      attack_vector: sql<number>`count(*) filter (where ${cases.tactic_profile}->'attack_vector'->>'value' = ${value("attack_vector")})`.mapWith(Number),
      impersonated_role: sql<number>`count(*) filter (where ${cases.tactic_profile}->'impersonated_role'->>'value' = ${value("impersonated_role")})`.mapWith(Number),
      requested_action: sql<number>`count(*) filter (where ${cases.tactic_profile}->'requested_action'->>'value' = ${value("requested_action")})`.mapWith(Number),
      requested_tool: sql<number>`count(*) filter (where ${cases.tactic_profile}->'requested_tool'->>'value' = ${value("requested_tool")})`.mapWith(Number),
      payment_channel: sql<number>`count(*) filter (where ${cases.tactic_profile}->'payment_channel'->>'value' = ${value("payment_channel")})`.mapWith(Number),
    }).from(cases).where(and(isNotNull(cases.tactic_profile), inArray(cases.status, validStatuses)));
    const N = row?.N ?? 0;
    if (N === 0) {
      return { N: 0, counts: {} };
    }

    const counts: Partial<Record<EnumField, number>> = {};
    for (const field of ENUM_FIELDS) {
      const val = targetProfile[field]?.value;
      if (typeof val === "string" && val.length > 0) counts[field] = row?.[field] ?? 0;
    }

    return { N, counts };
  } catch {
    console.error("[getEnumRarityCounts Error]");
    return { N: 0, counts: {} };
  }
}
