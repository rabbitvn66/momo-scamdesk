import { db } from "../client";
import { auditEvents } from "../schema";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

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

const AuditReadSchema = z.object({
  page: z.number().int().min(1).max(1_000_000),
  actor: z.enum(["ai", "analyst", "reporter", "system"]).optional(),
  action: z.string().max(100).regex(/^[a-zA-Z0-9_.:-]*$/).optional(),
});

/** Đọc 50 dòng/trang và một dòng dư để xác định liên kết trang tiếp. */
export async function getAuditEventsPage(input: z.infer<typeof AuditReadSchema>) {
  const filters = AuditReadSchema.parse(input);
  const rows = await db.select().from(auditEvents)
    .where(and(
      filters.actor ? eq(auditEvents.actor, filters.actor) : undefined,
      filters.action ? eq(auditEvents.action, filters.action) : undefined,
    ))
    .orderBy(desc(auditEvents.created_at), desc(auditEvents.id))
    .offset((filters.page - 1) * 50).limit(51);
  return { events: rows.slice(0, 50), hasNext: rows.length > 50 };
}
