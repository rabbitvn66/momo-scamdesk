import { db } from "../client";
import { auditEvents } from "../schema";

/**
 * @file audit.ts
 * @description Truy vấn lịch sử kiểm toán audit_events.
 */

export async function logAuditEvent(params: {
  actor: "ai" | "analyst" | "reporter" | "system";
  action: string;
  target_type: string;
  target_id: string;
  detail?: Record<string, unknown>;
}) {
  return await db.insert(auditEvents).values({
    actor: params.actor,
    action: params.action,
    target_type: params.target_type,
    target_id: params.target_id,
    detail: params.detail || {},
  });
}
