import { getCaseById } from "../db/queries/cases";
import { getEntitiesByCaseId } from "../db/queries/entities";

/**
 * @file review.ts
 * @description Xây dựng đối tượng review cho reporter xem trạng thái xử lý ca.
 */

export interface ReporterReviewEntity {
  id: string;
  type: string;
  value: string;
  bank: string | null;
  needs_confirmation: boolean;
}

export interface ReporterReview {
  summary: string | null;
  status: string;
  entities: ReporterReviewEntity[];
  needs_confirmation_fields: string[];
  degraded: boolean;
  notices: string[];
  amount_vnd?: number | null;
  transaction_time?: string | null;
}

/**
 * Xây dựng review object dành cho reporter:
 * - review.entities[] có `value` (giá trị đã chuẩn hóa, đủ để reporter đối chiếu và sửa)
 *   cùng needs_confirmation, id, type, bank; KHÔNG trả value_masked cho reporter.
 * - Nếu degraded: entities=[], notices cho reporter biết nhập tay
 */
export async function buildReporterReview(caseId: string): Promise<ReporterReview> {
  const caseRow = await getCaseById(caseId);

  if (!caseRow) {
    return {
      summary: null,
      status: "processing",
      entities: [],
      needs_confirmation_fields: [],
      degraded: false,
      notices: [],
    };
  }

  const isDegraded = caseRow.status === "degraded";

  if (isDegraded) {
    return {
      summary: caseRow.summary ?? null,
      status: caseRow.status,
      entities: [],
      needs_confirmation_fields: [],
      degraded: true,
      notices: ["AI tạm thời không đọc được, bạn có thể nhập tay"],
    };
  }

  const entityRows = await getEntitiesByCaseId(caseId);

  const reviewEntities: ReporterReviewEntity[] = entityRows.map((e) => ({
    id: e.id,
    type: e.type,
    value: e.value_normalized,
    bank: e.bank ?? null,
    needs_confirmation: e.needs_confirmation ?? false,
  }));

  const needsConfirmationFields = entityRows
    .filter((e) => e.needs_confirmation)
    .map((e) => e.type)
    .filter((v, i, arr) => arr.indexOf(v) === i); // unique types

  const notices: string[] = [];
  if (caseRow.status === "needs_confirmation") {
    notices.push("Vui lòng kiểm tra và xác nhận các thông tin cần xác nhận bên dưới");
  }

  return {
    summary: caseRow.summary ?? null,
    status: caseRow.status,
    entities: reviewEntities,
    needs_confirmation_fields: needsConfirmationFields,
    degraded: false,
    notices,
    amount_vnd: caseRow.amount_vnd ?? null,
    transaction_time: caseRow.transaction_time ? new Date(caseRow.transaction_time).toISOString() : null,
  };
}
