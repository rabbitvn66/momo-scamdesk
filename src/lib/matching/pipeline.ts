import { retrieveCandidates } from "./retrieve";
import { compareFreeTextFields } from "../ai/compare";
import { compareEnumFields } from "./fields";
import { calculateTacticScore } from "./score";
import { MATCHING_CONFIG_V1 } from "./config";
import { getEnumRarityCounts, buildRarityMap } from "./rarity";
import { upsertSuspectedLink } from "../db/queries/links";
import { getCaseById } from "../db/queries/cases";
import { audit } from "../audit";
import { TacticProfile } from "../ai/schemas/tactic-profile";
import { FieldComparisonResult } from "../ai/schemas/link-candidate";
import { PROMPT_VERSION as COMPARE_PROMPT_VERSION } from "../ai/prompts/compare.v2";

/**
 * @file pipeline.ts
 * @description Ghép nối toàn bộ luồng so khớp chiến thuật:
 * retrieve (K <= 5) -> compare (LLM <= 5 lần/ca, cache đối xứng) -> score (hàm thuần) -> upsert case_links (W7).
 *
 * Quy tắc bất biến:
 * - Tổng số lượt gọi LLM cho 1 ca <= 5 (đảm bảo bằng K <= 5).
 * - Trùng định danh (shared_indicators) là tín hiệu riêng, KHÔNG cộng vào điểm chiến thuật.
 * - Điểm chiến thuật do CODE tính qua calculateTacticScore.
 * - counter_evidence kết hợp từ LLM và code phát hiện các trường "different".
 * - Khi LLM degraded: bỏ qua 4 trường tự do (coi như unknown), không làm sập pipeline.
 */

export const MAX_CANDIDATES_K = 5;

export interface MatchingPipelineResult {
  candidateCount: number;
  linksCreatedCount: number;
  llmCallsCount: number;
}

/**
 * Kiểm tra xem profile có ít nhất 1 trường tự do khác null hay không
 */
export function hasAnyFreeTextField(profile: TacticProfile): boolean {
  return (
    Boolean(profile.scenario_steps?.value) ||
    Boolean(profile.distinctive_markers?.value) ||
    Boolean(profile.url_pattern?.value) ||
    Boolean(profile.impersonated_organization?.value)
  );
}

/**
 * Trích xuất nhãn hiển thị tiếng Việt cho các trường different
 */
export function buildCodeCounterEvidence(fieldResults: FieldComparisonResult[]): string[] {
  const codeCounter: string[] = [];
  for (const res of fieldResults) {
    if (res.status === "different") {
      codeCounter.push(`Khác biệt ở trường: ${res.reason}`);
    }
  }
  return codeCounter;
}

/** Pair stage shared by live retrieval and labeled evaluation. */
export async function runPairMatchingStage(profileA: TacticProfile, profileB: TacticProfile) {
  const enumResults = compareEnumFields(profileA, profileB);
  const canCompareFreeText = hasAnyFreeTextField(profileA) && hasAnyFreeTextField(profileB);
  const comparison = canCompareFreeText ? await compareFreeTextFields(profileA, profileB) : null;
  if (canCompareFreeText && !comparison) return null;
  const fieldResults = [...enumResults, ...(comparison?.field_results ?? [])];
  const { N, counts } = await getEnumRarityCounts(profileA);
  const score = calculateTacticScore(fieldResults, buildRarityMap(counts, N));
  return {
    score,
    fieldResults,
    counterEvidence: Array.from(new Set([...(comparison?.counter_evidence ?? []), ...buildCodeCounterEvidence(fieldResults)])),
  };
}

/** Pure assembly shared by live matching and isolated drill matching. */
export function assemblePairAssessment(
  enumResults: FieldComparisonResult[],
  comparison: { field_results: FieldComparisonResult[]; counter_evidence: string[] } | null,
  rarityMap: Record<string, number>
) {
  const fieldResults = [...enumResults, ...(comparison?.field_results ?? [])];
  return {
    score: calculateTacticScore(fieldResults, rarityMap),
    fieldResults,
    counterEvidence: Array.from(new Set([...(comparison?.counter_evidence ?? []), ...buildCodeCounterEvidence(fieldResults)])),
  };
}

/**
 * Chạy toàn bộ pipeline matching cho một ca đã sẵn sàng (status = "ready").
 */
export async function runMatchingPipeline(
  caseId: string,
  targetProfileOverride?: TacticProfile
): Promise<MatchingPipelineResult> {
  // 1. Lấy thông tin case và tactic_profile
  let profile = targetProfileOverride;
  if (!profile) {
    const caseRow = await getCaseById(caseId);
    if (!caseRow || !caseRow.tactic_profile) {
      return { candidateCount: 0, linksCreatedCount: 0, llmCallsCount: 0 };
    }
    profile = caseRow.tactic_profile as unknown as TacticProfile;
  }

  // 2. Thu hồi tối đa K=5 ứng viên tiềm năng
  const candidates = await retrieveCandidates(caseId, profile, MAX_CANDIDATES_K);
  if (candidates.length === 0) {
    await audit({
      actor: "ai",
      action: "match_case",
      targetType: "case",
      targetId: caseId,
      detail: { candidateCount: 0, linksCreatedCount: 0, llmCallsCount: 0 },
    });
    return { candidateCount: 0, linksCreatedCount: 0, llmCallsCount: 0 };
  }

  // 3. Tính rarity map cho các trường enum dựa trên dữ liệu kho
  const { N, counts } = await getEnumRarityCounts(profile);
  const rarityMap = buildRarityMap(counts, N);

  let linksCreatedCount = 0;
  let llmCallsCount = 0;

  // 4. Duyệt tuần tự từng ứng viên (K <= 5)
  for (const candidate of candidates) {
    const sharedIndicators = candidate.shared_indicators.map((si) => ({
      type: si.type,
      masked: si.masked,
    }));

    // a. So sánh 5 trường enum bằng code xác định
    const enumResults = compareEnumFields(profile, candidate.tactic_profile);

    // b. So sánh 4 trường tự do qua LLM (nếu cả 2 đều có dữ liệu)
    let freeTextResults: FieldComparisonResult[] = [];
    let llmCounterEvidence: string[] = [];

    const canCompareFreeText =
      hasAnyFreeTextField(profile) && hasAnyFreeTextField(candidate.tactic_profile);

    if (canCompareFreeText) {
      llmCallsCount++;
      const comparison = await compareFreeTextFields(profile, candidate.tactic_profile);

      if (comparison) {
        freeTextResults = comparison.field_results;
        llmCounterEvidence = comparison.counter_evidence || [];
      } else {
        // LLM degraded -> bỏ qua 4 trường này (không làm sập pipeline)
        freeTextResults = [
          {
            field: "scenario_steps",
            status: "unknown",
            reason: "LLM tạm thời không khả dụng",
            evidence_a: null,
            evidence_b: null,
          },
          {
            field: "distinctive_markers",
            status: "unknown",
            reason: "LLM tạm thời không khả dụng",
            evidence_a: null,
            evidence_b: null,
          },
          {
            field: "url_pattern",
            status: "unknown",
            reason: "LLM tạm thời không khả dụng",
            evidence_a: null,
            evidence_b: null,
          },
          {
            field: "impersonated_organization",
            status: "unknown",
            reason: "LLM tạm thời không khả dụng",
            evidence_a: null,
            evidence_b: null,
          },
        ];
      }
    }

    // c. Tổng hợp toàn bộ kết quả so khớp từng trường (5 enum + 4 free-text)
    const pair = assemblePairAssessment(enumResults, { field_results: freeTextResults, counter_evidence: llmCounterEvidence }, rarityMap);
    const allFieldResults = pair.fieldResults;
    const tacticScore = pair.score;
    const combinedCounterEvidence = pair.counterEvidence;

    // f. Điều kiện tạo link: trùng định danh HOẶC điểm chiến thuật >= t_suspect
    const shouldCreateLink =
      sharedIndicators.length > 0 || tacticScore >= MATCHING_CONFIG_V1.t_suspect;

    if (shouldCreateLink) {
      await upsertSuspectedLink({
        case_a: caseId,
        case_b: candidate.id,
        status: "suspected_link",
        score: tacticScore,
        shared_indicators: sharedIndicators,
        field_results: allFieldResults,
        counter_evidence: combinedCounterEvidence,
        config_version: MATCHING_CONFIG_V1.version,
        prompt_version: COMPARE_PROMPT_VERSION,
      });
      linksCreatedCount++;
    }
  }

  // 5. Audit nhật ký kiểm toán không chứa nội dung nhạy cảm
  await audit({
    actor: "ai",
    action: "match_case",
    targetType: "case",
    targetId: caseId,
    detail: {
      candidateCount: candidates.length,
      linksCreatedCount,
      llmCallsCount,
    },
  });

  return {
    candidateCount: candidates.length,
    linksCreatedCount,
    llmCallsCount,
  };
}
