import { db } from "../client";
import { auditEvents } from "../schema";
import { and, desc, eq, gte, lte, or, sql } from "drizzle-orm";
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
  target_id: z.string().trim().max(100).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

/** Đọc 50 dòng/trang và một dòng dư để xác định liên kết trang tiếp. */
export async function getAuditEventsPage(input: z.infer<typeof AuditReadSchema>) {
  const filters = AuditReadSchema.parse(input);
  const rawTarget = filters.target_id?.trim();
  const hsMatch = rawTarget?.match(/^HS-([0-9a-fA-F]{4,8})$/i);
  const targetCondition = rawTarget
    ? hsMatch
      ? sql`${auditEvents.target_id}::text ILIKE ${`${hsMatch[1].toLowerCase()}%`}`
      : or(
          sql`${auditEvents.target_id}::text ILIKE ${`${rawTarget}%`}`,
          sql`${auditEvents.id}::text ILIKE ${`${rawTarget}%`}`,
        )
    : undefined;

  const fromDate = filters.from ? new Date(`${filters.from}T00:00:00.000Z`) : undefined;
  const toDate = filters.to ? new Date(`${filters.to}T23:59:59.999Z`) : undefined;

  const rows = await db.select().from(auditEvents)
    .where(and(
      // Luôn áp dụng ở SQL trước phân trang, kể cả khi client lọc action trực tiếp.
      sql`left(${auditEvents.action}, 6) <> 'drill_'`,
      sql`${auditEvents.target_type} <> 'drill_assignment'`,
      sql`coalesce(${auditEvents.detail}->>'task_type', '') NOT IN ('training_feedback', 'persona')`,
      sql`coalesce(${auditEvents.detail}->>'scope', '') <> 'practice'`,
      filters.actor ? eq(auditEvents.actor, filters.actor) : undefined,
      filters.action ? eq(auditEvents.action, filters.action) : undefined,
      targetCondition,
      fromDate ? gte(auditEvents.created_at, fromDate) : undefined,
      toDate ? lte(auditEvents.created_at, toDate) : undefined,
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
