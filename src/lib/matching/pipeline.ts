import { retrieveCandidates } from "./retrieve";
import { compareFreeTextFields } from "../ai/compare";
import { calculateTacticScore } from "./score";
import { MATCHING_CONFIG_V1 } from "./config";
import { TacticProfile } from "../ai/schemas/tactic-profile";

/**
 * @file pipeline.ts
 * @description Ghép nối luồng: retrieve (K<=5) -> compare (LLM 1 lần/cặp) -> score (hàm thuần) -> tạo case_links (W7).
 */

export async function runMatchingPipeline(caseId: string, profile: TacticProfile): Promise<unknown[]> {
  const candidates = await retrieveCandidates(caseId, profile, 5);
  const results: unknown[] = [];

  for (const candidate of candidates) {
    // So sánh trường tự do qua LLM
    // Tính điểm
    // Nếu điểm >= t_suspect thì lưu vào case_links với status = suspected_link
  }

  return results;
}
