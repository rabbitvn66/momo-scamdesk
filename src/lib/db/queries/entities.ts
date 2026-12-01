import { db } from "../client";
import { entities } from "../schema";
import type { EntityType, ConfirmedByType } from "../schema";
import { and, eq, or, sql } from "drizzle-orm";
import type { LookupCandidate } from "@/lib/lookup/model";
import { confirmedIndicatorCondition } from "./indicators";

/**
 * @file entities.ts
 * @description Truy vấn và thao tác bảng entities (định danh của ca báo cáo).
 */

export interface InsertEntityRow {
  case_id: string;
  type: EntityType;
  value_normalized: string;
  value_masked: string;
  bank?: string | null;
  needs_confirmation?: boolean;
  confirmed_by?: ConfirmedByType | null;
  lookup_eligible?: boolean;
}

export async function getEntitiesByCaseId(caseId: string) {
  return await db.select().from(entities).where(eq(entities.case_id, caseId));
}

/** Xóa toàn bộ entities của một ca (phục vụ idempotent upsert) */
export async function deleteEntitiesByCaseId(caseId: string): Promise<void> {
  await db.delete(entities).where(eq(entities.case_id, caseId));
}

/** Chèn nhiều entities cùng lúc */
export async function insertEntities(rows: InsertEntityRow[]): Promise<void> {
  if (rows.length === 0) return;
  await db.insert(entities).values(
    rows.map((r) => ({
      case_id: r.case_id,
      type: r.type,
      value_normalized: r.value_normalized,
      value_masked: r.value_masked,
      bank: r.bank ?? null,
      needs_confirmation: r.needs_confirmation ?? false,
      confirmed_by: r.confirmed_by ?? null,
      lookup_eligible: r.lookup_eligible ?? false,
    }))
  );
}

/** Cập nhật entity sau khi reporter xác nhận (re-normalize + xác nhận) */
export async function updateEntityConfirmed(
  entityId: string,
  params: {
    value_normalized: string;
    value_masked: string;
    needs_confirmation: boolean;
    confirmed_by: ConfirmedByType;
  }
): Promise<void> {
  await db
    .update(entities)
    .set({
      value_normalized: params.value_normalized,
      value_masked: params.value_masked,
      needs_confirmation: params.needs_confirmation,
      confirmed_by: params.confirmed_by,
    })
    .where(eq(entities.id, entityId));
}

/** Lấy entity theo id */
export async function getEntityById(entityId: string) {
  const result = await db.select().from(entities).where(eq(entities.id, entityId)).limit(1);
  return result[0] ?? null;
}

/** Chỉ đọc sự tồn tại; không trả định danh, số báo cáo hoặc thông tin hồ sơ. */
export async function hasEligibleIndicator(
  candidates: readonly LookupCandidate[]
): Promise<boolean> {
  if (candidates.length === 0) return false;
  const rows = await db
    .select({ found: sql<number>`1` })
    .from(entities)
    .where(
      and(
        confirmedIndicatorCondition(),
        or(
          ...candidates.map((candidate) =>
            and(
              eq(entities.type, candidate.type),
              eq(entities.value_normalized, candidate.normalized)
            )
          )
        )
      )
    )
    .limit(1);
  return rows.length > 0;
}
