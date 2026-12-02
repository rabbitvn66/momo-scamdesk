import { db } from "../client";
import { auditEvents } from "../schema";
import { and, desc, eq, sql } from "drizzle-orm";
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
      // Luôn áp dụng ở SQL trước phân trang, kể cả khi client lọc action trực tiếp.
      sql`left(${auditEvents.action}, 6) <> 'drill_'`,
      sql`${auditEvents.target_type} <> 'drill_assignment'`,
      sql`coalesce(${auditEvents.detail}->>'task_type', '') NOT IN ('training_feedback', 'persona')`,
      sql`coalesce(${auditEvents.detail}->>'scope', '') <> 'practice'`,
      filters.actor ? eq(auditEvents.actor, filters.actor) : undefined,
      filters.action ? eq(auditEvents.action, filters.action) : undefined,
    ))
    .orderBy(desc(auditEvents.created_at), desc(auditEvents.id))
    .offset((filters.page - 1) * 50).limit(51);
  return { events: rows.slice(0, 50), hasNext: rows.length > 50 };
}

/** Chỉ route admin gọi; không nhận bộ lọc từ client. */
export async function getDrillAuditEvents() {
  const rows = await db.select({ action: auditEvents.action, created_at: auditEvents.created_at })
    .from(auditEvents).where(sql`left(${auditEvents.action}, 6) = 'drill_'`)
    .orderBy(desc(auditEvents.created_at), desc(auditEvents.id)).limit(50);
  return rows.map((row) => ({ ...row, created_at: row.created_at.toISOString() }));
}
