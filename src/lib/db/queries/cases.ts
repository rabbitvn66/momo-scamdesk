import { db } from "../client";
import { parseShortReference } from "@/lib/analyst/references";
import { cases, caseLinks, entities, auditEvents, LINK_STATUSES } from "../schema";
import type { CaseStatus, CaseOutcome } from "../schema";
import { and, asc, count, desc, eq, ilike, isNotNull, isNull, ne, or, sql, type SQL } from "drizzle-orm";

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

export interface CasesQueueParams {
  q?: string;
  status?: string;
  family?: string;
  source?: string; // "non_sim" (default) | "all" | "reporter" | "seed" | "sim"
  owner?: string; // "all" | "unassigned" | specific owner
  sort?: "priority" | "newest" | "oldest" | "amount";
  page?: number;
  pageSize?: number;
}

export interface CasesQueueResult {
  cases: Awaited<ReturnType<typeof getCasesList>>;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  ownerOptions?: string[];
}

/** Danh sách ca phân trang, tìm kiếm, lọc và sắp xếp phía server cho hàng đợi analyst */
export async function getCasesQueue(params: CasesQueueParams = {}): Promise<CasesQueueResult> {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));


  const conditions: SQL[] = [];

  // Default prioritizes reporter/seed (non_sim); sim has its own filter
  const sourceFilter = params.source || "non_sim";
  if (sourceFilter === "non_sim") {
    conditions.push(ne(cases.source, "sim"));
  } else if (sourceFilter === "reporter" || sourceFilter === "seed" || sourceFilter === "sim") {
    conditions.push(eq(cases.source, sourceFilter));
  }

  const ownerSourceConditions = [...conditions];
  if (params.status && params.status !== "all") {
    conditions.push(eq(cases.status, params.status as CaseStatus));
  }

  if (params.family && params.family !== "all") {
    conditions.push(eq(cases.scenario_family, params.family));
  }

  if (params.owner && params.owner !== "all") {
    if (params.owner === "unassigned") {
      conditions.push(or(isNull(cases.owner), eq(cases.owner, ""))!);
    } else {
      conditions.push(eq(cases.owner, params.owner));
    }
  }

  const rawQ = params.q?.trim();
  if (rawQ) {
    const hsMatch = parseShortReference(rawQ);
    if (hsMatch?.prefix === "HS") {
      conditions.push(sql`${cases.id}::text ILIKE ${`%${hsMatch.suffix}`}`);
    } else if (/^[0-9a-fA-F-]{8,36}$/.test(rawQ)) {
      conditions.push(sql`${cases.id}::text ILIKE ${`${rawQ.toLowerCase()}%`}`);
    } else {
      const pattern = `%${rawQ}%`;
      conditions.push(
        or(
          ilike(cases.summary, pattern),
          ilike(cases.raw_text, pattern),
          ilike(cases.owner, pattern),
          sql`${cases.id}::text ILIKE ${`${rawQ.toLowerCase()}%`}`,
        )!,
      );
    }
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ total }] = await db
    .select({ total: count() })
    .from(cases)
    .where(whereClause);

  const totalCount = Number(total ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentPage = Math.min(page, totalPages);
  const offset = (currentPage - 1) * pageSize;
  const removedStatuses = ["removed_link", "rejected_link"] as const;
  const orderBy =
    params.sort === "newest"
      ? [desc(cases.created_at), desc(cases.id)]
      : params.sort === "oldest"
        ? [asc(cases.created_at), asc(cases.id)]
        : params.sort === "amount"
          ? [sql`${cases.amount_vnd} DESC NULLS LAST`, desc(cases.created_at), desc(cases.id)]
          : [sql`${cases.urgency_score} DESC NULLS LAST`, desc(cases.created_at), desc(cases.id)];

  const rows = await db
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
    .where(whereClause)
    .orderBy(...orderBy)
    .limit(pageSize)
    .offset(offset);

  const ownerRows = await db.selectDistinct({ owner: cases.owner }).from(cases)
    .where(and(...ownerSourceConditions, isNotNull(cases.owner), ne(cases.owner, "")))
    .orderBy(asc(cases.owner));
  const ownerOptions = ownerRows.map(row => row.owner).filter((owner): owner is string => Boolean(owner && owner !== "all" && owner !== "unassigned"));
  return {
    cases: rows,
    ownerOptions,
    total: totalCount,
    page: currentPage,
    pageSize,
    totalPages,
  };
}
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

/** Atomic analyst mutation: workflow state, revocation and audit succeed together. */
export class CaseUpdateConflict extends Error {}
export async function updateCaseAnalyst(
  id: string,
  params: UpdateCaseAnalystParams,
  observed?: { status: CaseStatus; outcome: CaseOutcome | null; reason?: string }
): Promise<void> {
  await db.transaction(async tx => {
    const [row] = await tx.select().from(cases).where(eq(cases.id, id)).for("update");
    if (!row || (observed && (row.status !== observed.status || row.outcome !== observed.outcome))) {
      throw new CaseUpdateConflict("Hồ sơ đã thay đổi. Vui lòng tải lại.");
    }
    const setValues: Partial<typeof cases.$inferInsert> = { updated_at: new Date() };
    if (params.status !== undefined) setValues.status = params.status;
    if (params.owner !== undefined) setValues.owner = params.owner;
    if (params.due_at !== undefined) setValues.due_at = params.due_at;
    if (params.outcome !== undefined) setValues.outcome = params.outcome;
    if (params.closed_at !== undefined && row.status !== "closed") setValues.closed_at = params.closed_at;
    await tx.update(cases).set(setValues).where(eq(cases.id, id));
    await tx.insert(auditEvents).values({
      actor: "analyst", action: "analyst_update_case", target_type: "case", target_id: id,
      detail: { changedFields: Object.keys(params).filter(key => params[key as keyof UpdateCaseAnalystParams] !== undefined),
        previous_status: row.status, new_status: params.status ?? row.status, reason: observed?.reason },
    });
    if (params.outcome !== undefined && params.outcome !== "confirmed_scam") {
      // Explicitly revise even seed-preconfirmed flags when a human records a non-scam/unknown outcome.
      const revoked = await tx.update(entities).set({ lookup_eligible: false }).where(and(eq(entities.case_id, id), eq(entities.lookup_eligible, true))).returning({ id: entities.id });
      if (revoked.length) await tx.insert(auditEvents).values({
        actor: "analyst", action: "indicators_revoked_auto", target_type: "case", target_id: id,
        detail: { previous_outcome: row.outcome, new_outcome: params.outcome, reason: observed?.reason, revoked_count: revoked.length, revoked_ids: revoked.map(entity => entity.id) },
      });
    }
  });
}

/** Update priority without replacing a later workflow decision. */
export async function updateCaseUrgency(id: string, urgencyScore: number): Promise<void> {
  await db.update(cases).set({ urgency_score: urgencyScore }).where(eq(cases.id, id));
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
