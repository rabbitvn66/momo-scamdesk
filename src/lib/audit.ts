import { logAuditEvent } from "./db/queries/audit";

/**
 * @file audit.ts
 * @description Tiện ích ghi audit event tập trung cho các thao tác quan trọng.
 * Lưu ý: KHÔNG bao giờ ghi toàn văn nội dung người dùng nhập vào nhật ký kiểm toán.
 */

export async function audit(params: {
  actor: "ai" | "analyst" | "reporter" | "system";
  action: string;
  targetType: string;
  targetId: string;
  detail?: Record<string, unknown>;
}) {
  try {
    await logAuditEvent({
      actor: params.actor,
      action: params.action,
      target_type: params.targetType,
      target_id: params.targetId,
      detail: params.detail,
    });
  } catch (error) {
    console.error("[Audit Error] Không thể ghi audit event:", error);
  }
}
