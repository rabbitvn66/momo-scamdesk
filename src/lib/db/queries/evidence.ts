import { db } from "../client";
import { evidenceRefs } from "../schema";
import type { EvidenceSource, EvidenceProvenance, EvidenceLevel } from "../schema";
import { eq } from "drizzle-orm";

/**
 * @file evidence.ts
 * @description Truy vấn và thao tác bảng evidence_refs.
 */

export interface InsertEvidenceRow {
  case_id: string;
  field_path: string;
  source: EvidenceSource;
  file_id?: string | null;
  excerpt?: string | null;
  provenance: EvidenceProvenance;
  level: EvidenceLevel;
  verified_verbatim?: boolean | null;
}

export async function getEvidenceByCaseId(caseId: string) {
  return await db.select().from(evidenceRefs).where(eq(evidenceRefs.case_id, caseId));
}

/** Xóa toàn bộ evidence_refs của một ca (phục vụ idempotent upsert) */
export async function deleteEvidenceByCaseId(caseId: string): Promise<void> {
  await db.delete(evidenceRefs).where(eq(evidenceRefs.case_id, caseId));
}

/** Chèn nhiều evidence_refs cùng lúc */
export async function insertEvidenceRefs(rows: InsertEvidenceRow[]): Promise<void> {
  if (rows.length === 0) return;
  await db.insert(evidenceRefs).values(
    rows.map((r) => ({
      case_id: r.case_id,
      field_path: r.field_path,
      source: r.source,
      file_id: r.file_id ?? null,
      excerpt: r.excerpt ?? null,
      provenance: r.provenance,
      level: r.level,
      verified_verbatim: r.verified_verbatim ?? null,
    }))
  );
}
