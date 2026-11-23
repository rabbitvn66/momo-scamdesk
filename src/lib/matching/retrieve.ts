import { db } from "../db/client";
import { cases, entities } from "../db/schema";
import { eq, or } from "drizzle-orm";
import { TacticProfile } from "../ai/schemas/tactic-profile";

/**
 * @file retrieve.ts
 * @description Thu hồi ứng viên liên kết tiềm năng (Candidate Retrieval), giới hạn K <= 5 để tiết kiệm hạn mức (W7).
 */

export async function retrieveCandidates(targetCaseId: string, profile: TacticProfile, limitK = 5) {
  // 1. Tìm các ca có định danh trùng
  // 2. Tìm các ca cùng scenario_family hoặc trùng trường phân biệt
  // 3. Giữ tối đa K ứng viên
  console.log(`[Retrieval] Đang tìm ứng viên liên kết cho ca ${targetCaseId}, scenario: ${profile.scenario_family}`);
  return [];
}
