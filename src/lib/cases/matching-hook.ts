import { runMatchingPipeline } from "../matching/pipeline";
import { getLinkedCount, updateCaseAfterConfirm, getCaseById } from "../db/queries/cases";
import { calculateUrgencyScore } from "../triage/urgency";

/**
 * @file matching-hook.ts
 * @description Hook kích hoạt sau khi reporter xác nhận hồ sơ ca (chuyển sang "ready").
 * - Gọi pipeline matching phân tích liên kết chéo.
 * - Cập nhật lại urgency_score của ca dựa trên số liên kết mới tìm thấy.
 * - Bọc try/catch an toàn: lỗi pipeline không bao giờ làm hỏng luồng PATCH confirm của người dùng.
 */

export async function runMatchingAfterConfirm(caseId: string): Promise<"completed" | "unavailable" | "no_profile"> {
  try {
    const original = await getCaseById(caseId);
    if (!original?.tactic_profile) return "no_profile";
    // 1. Chạy pipeline so khớp
    await runMatchingPipeline(caseId);

    // 2. Cập nhật lại urgency_score kèm linkedCasesCount mới
    const linkedCount = await getLinkedCount(caseId);
    const caseRow = await getCaseById(caseId);

    if (caseRow) {
      const updatedUrgency = calculateUrgencyScore({
        amountVnd: caseRow.amount_vnd,
        transactionTime: caseRow.transaction_time,
        linkedCasesCount: linkedCount,
      });

      const currentFieldState = (caseRow.field_state as Record<string, string>) || {};
      await updateCaseAfterConfirm(caseId, {
        status: caseRow.status,
        urgency_score: updatedUrgency,
        field_state: currentFieldState,
        amount_vnd: caseRow.amount_vnd,
        transaction_time: caseRow.transaction_time,
      });
    }
    return "completed";
  } catch {
    console.error("[Matching Hook Error]");
    return "unavailable";
  }
}
