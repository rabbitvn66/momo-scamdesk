import { MATCHING_CONFIG_V1 } from "./config";
import { FieldComparisonResult } from "../ai/schemas/link-candidate";

/**
 * @file score.ts
 * @description Tính điểm tương đồng chiến thuật có trọng số theo độ hiếm (W7).
 * Hàm thuần xác định, không gọi LLM bên trong hàm này.
 * 
 * Công thức (docs/06_ai_design.md mục 5.4):
 * s_f = 1 (match) | 0.5 (partial_match) | 0 (different); unknown bị loại
 * rarity_f = ln((N + 1) / (count(value_f) + 1))
 * w_f = base_weight_f * rarity_f
 * score = Σ(w_f * s_f) / Σ(w_f)
 */

export function calculateTacticScore(
  fieldResults: FieldComparisonResult[],
  rarityMap: Record<string, number> = {}
): number {
  let weightedScoreSum = 0;
  let totalWeight = 0;

  for (const res of fieldResults) {
    if (res.status === "unknown") continue; // unknown bị loại khỏi mẫu số

    const statusScore = res.status === "match" ? 1.0 : res.status === "partial_match" ? 0.5 : 0.0;
    const baseWeight = MATCHING_CONFIG_V1.base_weights[res.field] || 1.0;
    const rarity = rarityMap[res.field] || 1.0;
    const weight = baseWeight * rarity;

    weightedScoreSum += weight * statusScore;
    totalWeight += weight;
  }

  if (totalWeight === 0) return 0;
  return Number((weightedScoreSum / totalWeight).toFixed(4));
}
