import { db } from "../client";
import { caseLinks } from "../schema";
import type { LinkStatus } from "../schema";
import { or, eq, desc, and, sql } from "drizzle-orm";

/**
 * @file links.ts
 * @description Truy vấn và thao tác liên kết giữa các ca (bảng case_links).
 */

export interface InsertCaseLinkParams {
  case_a: string;
  case_b: string;
  status?: LinkStatus;
  score: number;
  shared_indicators?: unknown;
  field_results?: unknown;
  counter_evidence?: unknown;
  config_version: string;
  prompt_version?: string | null;
}

export interface UpdateLinkDecisionParams {
  status: LinkStatus;
  decided_by: string;
  decision_reason: string;
}

/**
 * Lấy danh sách liên kết của một ca:
 * - Sắp xếp theo score DESC
 * - Mặc định lọc bỏ các liên kết có status = 'removed_link'
 */
export async function getLinksForCase(caseId: string, includeRemoved = false) {
  const conditions = [or(eq(caseLinks.case_a, caseId), eq(caseLinks.case_b, caseId))];
  if (!includeRemoved) {
    conditions.push(sql`${caseLinks.status} != 'removed_link'`);
  }

  return await db
    .select()
    .from(caseLinks)
    .where(and(...conditions))
    .orderBy(desc(caseLinks.score));
}

/**
 * Tìm link cụ thể theo id
 */
export async function getLinkById(linkId: string) {
  const result = await db
    .select()
    .from(caseLinks)
    .where(eq(caseLinks.id, linkId))
    .limit(1);
  return result[0] ?? null;
}

/**
 * Tìm link giữa cặp ca (không phân biệt thứ tự a, b)
 */
export async function getLinkByPair(caseA: string, caseB: string) {
  const result = await db
    .select()
    .from(caseLinks)
    .where(
      sql`LEAST(${caseLinks.case_a}, ${caseLinks.case_b}) = LEAST(${caseA}, ${caseB})
      AND GREATEST(${caseLinks.case_a}, ${caseLinks.case_b}) = GREATEST(${caseA}, ${caseB})`
    )
    .limit(1);
  return result[0] ?? null;
}

/**
 * Chèn link mới với onConflictDoNothing:
 * - Bảo đảm idempotent, không trùng lặp cặp
 * - Nếu link đã tồn tại và đã được analyst quyết định (confirmed/rejected/removed), không ghi đè
 */
export async function upsertSuspectedLink(params: InsertCaseLinkParams): Promise<void> {
  const [firstCase, secondCase] =
    params.case_a.localeCompare(params.case_b) <= 0
      ? [params.case_a, params.case_b]
      : [params.case_b, params.case_a];

  // Kiểm tra nếu đã có link được quyết định bởi analyst thì không ghi đè
  const existing = await getLinkByPair(firstCase, secondCase);
  if (existing) {
    if (
      existing.status === "confirmed_link" ||
      existing.status === "rejected_link" ||
      existing.status === "removed_link"
    ) {
      // Giữ nguyên quyết định của analyst
      return;
    }

    // Nếu vẫn là suspected_link, cập nhật lại điểm và bằng chứng mới nhất
    await db
      .update(caseLinks)
      .set({
        score: params.score,
        shared_indicators: params.shared_indicators,
        field_results: params.field_results,
        counter_evidence: params.counter_evidence,
        config_version: params.config_version,
        prompt_version: params.prompt_version,
      })
      .where(eq(caseLinks.id, existing.id));
    return;
  }

  // Chèn mới
  await db
    .insert(caseLinks)
    .values({
      case_a: firstCase,
      case_b: secondCase,
      status: params.status ?? "suspected_link",
      score: params.score,
      shared_indicators: params.shared_indicators,
      field_results: params.field_results,
      counter_evidence: params.counter_evidence,
      config_version: params.config_version,
      prompt_version: params.prompt_version,
    })
    .onConflictDoNothing();
}

/**
 * Analyst cập nhật quyết định cho link (confirm, reject, remove)
 */
export async function updateLinkDecision(
  linkId: string,
  params: UpdateLinkDecisionParams
): Promise<void> {
  await db
    .update(caseLinks)
    .set({
      status: params.status,
      decided_by: params.decided_by,
      decision_reason: params.decision_reason,
      decided_at: new Date(),
    })
    .where(eq(caseLinks.id, linkId));
}
