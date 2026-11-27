import { db } from "../client";
import { caseFiles } from "../schema";
import { and, eq, isNull, lt, sql } from "drizzle-orm";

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
        sql`${caseFiles.data} IS NOT NULL`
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
        lt(caseFiles.delete_after, now)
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
