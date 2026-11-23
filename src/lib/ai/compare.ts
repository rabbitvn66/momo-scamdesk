import { generateStructured } from "./adapter";
import { LinkCandidateComparisonSchema, LinkCandidateComparison } from "./schemas/link-candidate";
import { COMPARE_PROMPT_V1 } from "./prompts/compare.v1";
import { TacticProfile } from "./schemas/tactic-profile";

/**
 * @file compare.ts
 * @description LLM đánh giá các trường tự do giữa 2 ca để so khớp chiến thuật (W7).
 * Mỗi cặp ca chỉ gọi tối đa 1 lần, kết quả được cache.
 */

export async function compareFreeTextFields(
  profileA: TacticProfile,
  profileB: TacticProfile
): Promise<LinkCandidateComparison | null> {
  const input = JSON.stringify({ case_a: profileA, case_b: profileB });
  const result = await generateStructured({
    schema: LinkCandidateComparisonSchema,
    system: COMPARE_PROMPT_V1,
    input,
    cacheKey: `compare_${hashPair(profileA, profileB)}`,
  });

  return result.success ? result.data : null;
}

function hashPair(a: unknown, b: unknown): string {
  return "hash_" + JSON.stringify(a).length + "_" + JSON.stringify(b).length;
}
