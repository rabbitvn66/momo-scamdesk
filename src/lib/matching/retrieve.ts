import { db } from "../db/client";
import { cases, entities } from "../db/schema";
import { eq, ne, and, inArray, sql } from "drizzle-orm";
import { TacticProfile } from "../ai/schemas/tactic-profile";

/**
 * @file retrieve.ts
 * @description Thu hồi tối đa K <= 5 ứng viên liên kết tiềm năng theo docs/06_ai_design.md mục 5.2.
 * Nguồn ứng viên:
 * 1. Ca có định danh chuẩn hóa trùng (type, value_normalized).
 * 2. Ca có cùng scenario_family HOẶC trùng >= 1 trường phân biệt:
 *    (impersonated_organization, requested_tool, distinctive_markers, url_pattern)
 *
 * Tiền lọc xếp hạng:
 * - Ưu tiên trùng định danh trước.
 * - Sau đó theo số trường phân biệt trùng.
 * - Sau đó cùng scenario_family.
 * - Chỉ lấy ca status ∈ ['ready', 'in_progress', 'closed'] và tactic_profile IS NOT NULL.
 * - Loại trừ chính ca đích (targetCaseId).
 * - Loại trừ ca source="sim" nếu ca đích là reporter.
 */

export interface CandidateCase {
  id: string;
  source: string;
  status: string;
  tactic_profile: TacticProfile;
  shared_indicators: Array<{ type: string; masked: string; raw_value: string }>;
  distinctive_matches_count: number;
  same_family: boolean;
  score_hint: number;
}

/**
 * Chuẩn hóa chuỗi so sánh phân biệt (lowercase, bỏ khoảng trắng thừa)
 */
function normalizeDistinctiveString(val: unknown): string {
  if (typeof val !== "string") return "";
  return val.trim().toLowerCase();
}

/**
 * Trích xuất các chuỗi phân biệt từ một profile để so khớp nhanh
 */
function extractDistinctiveMarkers(profile: TacticProfile): {
  org: string;
  tool: string;
  url: string;
  markers: string[];
} {
  const org = normalizeDistinctiveString(profile.impersonated_organization?.value);
  const tool = normalizeDistinctiveString(profile.requested_tool?.value);
  const url = normalizeDistinctiveString(profile.url_pattern?.value);

  const rawMarkers = profile.distinctive_markers?.value;
  const markers: string[] = [];
  if (Array.isArray(rawMarkers)) {
    for (const m of rawMarkers) {
      const norm = normalizeDistinctiveString(m);
      if (norm) markers.push(norm);
    }
  }

  return { org, tool, url, markers };
}

export async function retrieveCandidates(
  targetCaseId: string,
  targetProfile: TacticProfile,
  limitK = 5
): Promise<CandidateCase[]> {
  const validStatuses = ["ready", "in_progress", "closed"] as const;

  // 1. Lấy thông tin nguồn của target case (để loại source="sim" nếu target là reporter)
  const targetCaseRow = await db
    .select({ source: cases.source })
    .from(cases)
    .where(eq(cases.id, targetCaseId))
    .limit(1);

  const targetSource = targetCaseRow[0]?.source ?? "reporter";
  const excludeSim = targetSource === "reporter";

  // 2. Lấy danh sách entities của ca đích
  const targetEntities = await db
    .select({
      type: entities.type,
      value_normalized: entities.value_normalized,
      value_masked: entities.value_masked,
    })
    .from(entities)
    .where(eq(entities.case_id, targetCaseId));

  // Map theo `type:value_normalized` để tra nhanh
  const targetIndicatorMap = new Map<string, { type: string; masked: string; raw_value: string }>();
  for (const ent of targetEntities) {
    if (ent.value_normalized) {
      targetIndicatorMap.set(`${ent.type}:${ent.value_normalized}`, {
        type: ent.type,
        masked: ent.value_masked,
        raw_value: ent.value_normalized,
      });
    }
  }

  // 3. Tìm các ca có entity trùng định danh chuẩn hóa
  const sharedCaseIdsMap = new Map<string, Array<{ type: string; masked: string; raw_value: string }>>();
  if (targetEntities.length > 0) {
    const conditions = targetEntities.map((ent) =>
      and(eq(entities.type, ent.type), eq(entities.value_normalized, ent.value_normalized))
    );

    const matchedEntities = await db
      .select({
        case_id: entities.case_id,
        type: entities.type,
        value_normalized: entities.value_normalized,
        value_masked: entities.value_masked,
      })
      .from(entities)
      .where(and(sql`(${sql.join(conditions, sql` OR `)})`, ne(entities.case_id, targetCaseId)));

    for (const match of matchedEntities) {
      if (!match.case_id) continue;
      const key = `${match.type}:${match.value_normalized}`;
      const original = targetIndicatorMap.get(key) || {
        type: match.type,
        masked: match.value_masked,
        raw_value: match.value_normalized,
      };

      const existing = sharedCaseIdsMap.get(match.case_id) || [];
      if (!existing.some((e) => e.type === original.type && e.raw_value === original.raw_value)) {
        existing.push(original);
      }
      sharedCaseIdsMap.set(match.case_id, existing);
    }
  }

  // 4. Lấy tất cả các ca ứng viên tiềm năng có tactic_profile
  // Lọc: khác targetId, status ∈ validStatuses, tactic_profile IS NOT NULL
  const baseConditions = [
    ne(cases.id, targetCaseId),
    inArray(cases.status, validStatuses),
    sql`${cases.tactic_profile} IS NOT NULL`,
  ];

  if (excludeSim) {
    baseConditions.push(ne(cases.source, "sim"));
  }

  const poolCases = await db
    .select({
      id: cases.id,
      source: cases.source,
      status: cases.status,
      tactic_profile: cases.tactic_profile,
      scenario_family: cases.scenario_family,
    })
    .from(cases)
    .where(and(...baseConditions));

  const targetDistinctive = extractDistinctiveMarkers(targetProfile);
  const targetFamily = targetProfile.scenario_family;

  const scoredCandidates: CandidateCase[] = [];

  for (const poolCase of poolCases) {
    const poolProfile = poolCase.tactic_profile as unknown as TacticProfile;
    if (!poolProfile || typeof poolProfile !== "object") continue;

    const sharedIndicators = sharedCaseIdsMap.get(poolCase.id) || [];
    const poolDistinctive = extractDistinctiveMarkers(poolProfile);

    // Đếm số trường phân biệt trùng
    let distinctiveMatchesCount = 0;
    if (
      targetDistinctive.org &&
      poolDistinctive.org &&
      targetDistinctive.org === poolDistinctive.org
    ) {
      distinctiveMatchesCount++;
    }
    if (
      targetDistinctive.tool &&
      poolDistinctive.tool &&
      targetDistinctive.tool === poolDistinctive.tool
    ) {
      distinctiveMatchesCount++;
    }
    if (
      targetDistinctive.url &&
      poolDistinctive.url &&
      targetDistinctive.url === poolDistinctive.url
    ) {
      distinctiveMatchesCount++;
    }
    const commonMarkers = targetDistinctive.markers.filter((m) =>
      poolDistinctive.markers.includes(m)
    );
    distinctiveMatchesCount += commonMarkers.length;

    const sameFamily =
      Boolean(targetFamily && poolProfile.scenario_family && targetFamily === poolProfile.scenario_family);

    // Điều kiện đủ để là ứng viên (docs 5.2):
    // (1) Có định danh trùng
    // (2) Cùng scenario_family HOẶC trùng >= 1 trường phân biệt
    const isEligible = sharedIndicators.length > 0 || sameFamily || distinctiveMatchesCount >= 1;
    if (!isEligible) continue;

    // Điểm gợi ý xếp hạng tiền lọc (ranking):
    // Ưu tiên trùng định danh cao nhất (+100 mỗi định danh), rồi trường phân biệt (+10 mỗi trường), rồi cùng family (+1)
    const scoreHint =
      sharedIndicators.length * 100 + distinctiveMatchesCount * 10 + (sameFamily ? 1 : 0);

    scoredCandidates.push({
      id: poolCase.id,
      source: poolCase.source,
      status: poolCase.status,
      tactic_profile: poolProfile,
      shared_indicators: sharedIndicators,
      distinctive_matches_count: distinctiveMatchesCount,
      same_family: sameFamily,
      score_hint: scoreHint,
    });
  }

  // 5. Sắp xếp theo score_hint DESC và lấy tối đa limitK (mặc định 5)
  scoredCandidates.sort((a, b) => b.score_hint - a.score_hint);
  return scoredCandidates.slice(0, limitK);
}
