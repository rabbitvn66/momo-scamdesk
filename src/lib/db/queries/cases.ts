import { db } from "../client";
import { cases, caseLinks, LINK_STATUSES } from "../schema";
import type { CaseStatus, CaseOutcome } from "../schema";
import { and, desc, eq, sql } from "drizzle-orm";

/** Roll back only the new, unprocessed case when saving its attachment failed. */
export async function discardUnprocessedCase(id: string): Promise<void> {
  await db.delete(cases).where(and(eq(cases.id, id), eq(cases.status, "processing")));
}

/**
 * @file cases.ts
 * @description Truy vấn và thao tác bảng cases.
 */

export interface InsertCaseParams {
  source: "reporter" | "seed" | "sim";
  is_synthetic: boolean;
  status: CaseStatus;
  raw_text?: string;
  access_token?: string;
}

export interface UpdateCaseAfterExtractionParams {
  summary: string;
  tactic_profile: unknown;
  scenario_family: string | null;
  amount_vnd: number | null;
  transaction_time: Date | null;
  field_state: Record<string, string>;
  status: CaseStatus;
  prompt_version: string;
  model_name: string | null;
}

export interface UpdateCaseAfterConfirmParams {
  status: CaseStatus;
  urgency_score: number;
  field_state: Record<string, string>;
  amount_vnd?: number | null;
  transaction_time?: Date | null;
}

export interface UpdateCaseAnalystParams {
  status?: CaseStatus;
  owner?: string;
  due_at?: Date | null;
  outcome?: CaseOutcome;
  closed_at?: Date | null;
}

/** Danh sách ca cho analyst, sắp theo urgency_score DESC rồi created_at DESC, kèm linked_count */
export async function getCasesList(limit = 50) {
  // Tính linked_count bằng subquery inline
  const removedStatuses = ["removed_link", "rejected_link"] as const;
  const result = await db
    .select({
      id: cases.id,
      source: cases.source,
      is_synthetic: cases.is_synthetic,
      status: cases.status,
      summary: cases.summary,
      scenario_family: cases.scenario_family,
      amount_vnd: cases.amount_vnd,
      transaction_time: cases.transaction_time,
      urgency_score: cases.urgency_score,
      owner: cases.owner,
      due_at: cases.due_at,
      outcome: cases.outcome,
      prompt_version: cases.prompt_version,
      model_name: cases.model_name,
      created_at: cases.created_at,
      updated_at: cases.updated_at,
      closed_at: cases.closed_at,
      linked_count: sql<number>`(
        SELECT COUNT(*) FROM case_links
        WHERE (case_links.case_a = ${cases.id} OR case_links.case_b = ${cases.id})
          AND case_links.status NOT IN (${removedStatuses[0]}, ${removedStatuses[1]})
      )`.mapWith(Number),
    })
    .from(cases)
    .orderBy(desc(cases.urgency_score), desc(cases.created_at))
    .limit(limit);

  return result;
}

/** Lấy chi tiết ca theo id (không trả access_token) */
export async function getCaseById(id: string): Promise<{
  id: string;
  source: "reporter" | "seed" | "sim";
  is_synthetic: boolean;
  status: CaseStatus;
  raw_text: string | null;
  summary: string | null;
  tactic_profile: unknown;
  scenario_family: string | null;
  amount_vnd: number | null;
  transaction_time: Date | null;
  field_state: unknown;
  urgency_score: number | null;
  owner: string | null;
  due_at: Date | null;
  outcome: CaseOutcome | null;
  prompt_version: string | null;
  model_name: string | null;
  created_at: Date;
  updated_at: Date;
  closed_at: Date | null;
} | null> {
  const result = await db
    .select({
      id: cases.id,
      source: cases.source,
      is_synthetic: cases.is_synthetic,
      status: cases.status,
      raw_text: cases.raw_text,
      summary: cases.summary,
      tactic_profile: cases.tactic_profile,
      scenario_family: cases.scenario_family,
      amount_vnd: cases.amount_vnd,
      transaction_time: cases.transaction_time,
      field_state: cases.field_state,
      urgency_score: cases.urgency_score,
      owner: cases.owner,
      due_at: cases.due_at,
      outcome: cases.outcome,
      prompt_version: cases.prompt_version,
      model_name: cases.model_name,
      created_at: cases.created_at,
      updated_at: cases.updated_at,
      closed_at: cases.closed_at,
    })
    .from(cases)
    .where(eq(cases.id, id))
    .limit(1);
  return result[0] ?? null;
}

/** Lấy access_token hash đã lưu (chỉ dùng để verify reporter token) */
export async function getCaseAccessToken(id: string): Promise<string | null> {
  const result = await db
    .select({ access_token: cases.access_token })
    .from(cases)
    .where(eq(cases.id, id))
    .limit(1);
  return result[0]?.access_token ?? null;
}

/** Tạo ca mới, trả về id */
export async function insertCase(params: InsertCaseParams): Promise<string> {
  const result = await db
    .insert(cases)
    .values({
      source: params.source,
      is_synthetic: params.is_synthetic,
      status: params.status,
      raw_text: params.raw_text,
      access_token: params.access_token,
    })
    .returning({ id: cases.id });
  return result[0].id;
}

/** Cập nhật sau khi AI trích xuất thành công */
export async function updateCaseAfterExtraction(
  id: string,
  params: UpdateCaseAfterExtractionParams
): Promise<void> {
  await db
    .update(cases)
    .set({
      summary: params.summary,
      tactic_profile: params.tactic_profile,
      scenario_family: params.scenario_family,
      amount_vnd: params.amount_vnd,
      transaction_time: params.transaction_time,
      field_state: params.field_state,
      status: params.status,
      prompt_version: params.prompt_version,
      model_name: params.model_name,
      updated_at: new Date(),
    })
    .where(eq(cases.id, id));
}

/** Cập nhật trạng thái degraded khi AI thất bại */
export async function updateCaseStatusDegraded(id: string): Promise<void> {
  await db
    .update(cases)
    .set({ status: "degraded", updated_at: new Date() })
    .where(eq(cases.id, id));
}

/** Cập nhật sau khi reporter xác nhận */
export async function updateCaseAfterConfirm(
  id: string,
  params: UpdateCaseAfterConfirmParams
): Promise<void> {
  await db
    .update(cases)
    .set({
      status: params.status,
      urgency_score: params.urgency_score,
      field_state: params.field_state,
      amount_vnd: params.amount_vnd,
      transaction_time: params.transaction_time,
      updated_at: new Date(),
    })
    .where(eq(cases.id, id));
}

/** Cập nhật do analyst thao tác (trạng thái, người phụ trách, hạn xử lý, kết quả) */
export async function updateCaseAnalyst(
  id: string,
  params: UpdateCaseAnalystParams
): Promise<void> {
  const setValues: Partial<typeof cases.$inferInsert> = {
    updated_at: new Date(),
  };
  if (params.status !== undefined) setValues.status = params.status;
  if (params.owner !== undefined) setValues.owner = params.owner;
  if (params.due_at !== undefined) setValues.due_at = params.due_at;
  if (params.outcome !== undefined) setValues.outcome = params.outcome;
  if (params.closed_at !== undefined) setValues.closed_at = params.closed_at;

  await db.update(cases).set(setValues).where(eq(cases.id, id));
}

/** Đếm linked_count cho một ca (không tính removed/rejected) */
export async function getLinkedCount(caseId: string): Promise<number> {
  const result = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(caseLinks)
    .where(
      sql`(${caseLinks.case_a} = ${caseId} OR ${caseLinks.case_b} = ${caseId})
        AND ${caseLinks.status} NOT IN (${LINK_STATUSES[2]}, ${LINK_STATUSES[3]})`
    );
  return result[0]?.count ?? 0;
}
