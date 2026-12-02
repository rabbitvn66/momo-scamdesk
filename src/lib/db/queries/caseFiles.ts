import { db } from "../client";
import { caseFiles } from "../schema";
import { and, eq, isNull, sql } from "drizzle-orm";

/**
 * @file caseFiles.ts
 * @description Truy vấn và thao tác bảng case_files (tệp đính kèm ca báo cáo).
 */

export interface InsertCaseFileParams {
  case_id: string;
  mime_type: string;
  size_bytes: number;
  data: Buffer;
  delete_after: Date;
}

/** Lấy danh sách file của ca có data chưa bị xóa (dùng cho processCase) */
export async function getCaseFilesForProcessing(caseId: string) {
  return await db
    .select({
      id: caseFiles.id,
      mime_type: caseFiles.mime_type,
      size_bytes: caseFiles.size_bytes,
      data: caseFiles.data,
    })
    .from(caseFiles)
    .where(
      and(
        eq(caseFiles.case_id, caseId),
        isNull(caseFiles.deleted_at),
        sql`${caseFiles.data} IS NOT NULL`,
        sql`${caseFiles.delete_after} > now()`
      )
    );
}

/** Dọn dẹp lười: xóa data các file đã quá hạn trong ca này, trả về số lượng */
export async function markCaseFilesExpired(caseId: string): Promise<number> {
  const now = new Date();
  const result = await db
    .update(caseFiles)
    .set({ data: null, deleted_at: now })
    .where(
      and(
        eq(caseFiles.case_id, caseId),
        isNull(caseFiles.deleted_at),
        sql`${caseFiles.delete_after} <= ${now}`
      )
    );
  return (result as unknown as { rowCount?: number }).rowCount ?? 0;
}

/** Dọn dẹp hàng loạt: xóa data tất cả file đã quá hạn, trả về số lượng */
export async function markAllExpiredFiles(): Promise<number> {
  const now = new Date();
  const result = await db
    .update(caseFiles)
    .set({ data: null, deleted_at: now })
    .where(and(isNull(caseFiles.deleted_at), lt(caseFiles.delete_after, now)));
  return (result as unknown as { rowCount?: number }).rowCount ?? 0;
}

/** Lấy metadata các file đính kèm của ca (không trả bytes) */
export async function getCaseFilesMetadata(caseId: string) {
  const rows = await db
    .select({
      id: caseFiles.id,
      mime_type: caseFiles.mime_type,
      size_bytes: caseFiles.size_bytes,
      delete_after: caseFiles.delete_after,
      deleted_at: caseFiles.deleted_at,
      has_data: sql<boolean>`${caseFiles.data} IS NOT NULL`,
    })
    .from(caseFiles)
    .where(eq(caseFiles.case_id, caseId));
  return rows;
}

/** Lấy nội dung nhị phân của 1 file đính kèm thuộc ca */
export async function getCaseFileById(caseId: string, fileId: string) {
  const rows = await db
    .select({
      id: caseFiles.id,
      mime_type: caseFiles.mime_type,
      size_bytes: caseFiles.size_bytes,
      data: caseFiles.data,
      delete_after: caseFiles.delete_after,
      deleted_at: caseFiles.deleted_at,
    })
    .from(caseFiles)
    .where(and(eq(caseFiles.id, fileId), eq(caseFiles.case_id, caseId)))
    .limit(1);
  return rows[0] ?? null;
}

/** Chèn file đính kèm mới */
export async function insertCaseFile(params: InsertCaseFileParams): Promise<void> {
  await db.insert(caseFiles).values({
    case_id: params.case_id,
    mime_type: params.mime_type,
    size_bytes: params.size_bytes,
    data: params.data,
    delete_after: params.delete_after,
  });
}
