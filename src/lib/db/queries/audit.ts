import { db } from "../client";
import { auditEvents } from "../schema";
import { and, desc, eq, gte, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { auditTargetPrefixes, parseShortReference } from "@/lib/analyst/references";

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
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});

/** Đọc 50 dòng/trang và một dòng dư để xác định liên kết trang tiếp. */
export async function getAuditEventsPage(input: z.infer<typeof AuditReadSchema>) {
  const filters = AuditReadSchema.parse(input);
  const rawTarget = filters.target_id?.trim();
  const ref = rawTarget ? parseShortReference(rawTarget) : null;
  const type = ref ? Object.entries(auditTargetPrefixes).find(([, prefix]) => prefix === ref.prefix)?.[0] : undefined;
  const targetCondition = rawTarget
    ? ref?.prefix === "NK"
      ? sql`${auditEvents.id}::text ILIKE ${"%" + ref.suffix}`
      : ref?.prefix === "HS"
        ? or(and(eq(auditEvents.target_type, "case"), sql`${auditEvents.target_id} ILIKE ${"%" + ref.suffix}`),
             sql`coalesce(${auditEvents.detail}->>'case_id', ${auditEvents.detail}->>'caseId', '') ILIKE ${"%" + ref.suffix}`)
        : ref && type
          ? and(eq(auditEvents.target_type, type), sql`${auditEvents.target_id} ILIKE ${"%" + ref.suffix}`)
          : ref?.prefix === "DT"
            ? sql`${auditEvents.target_id} ILIKE ${"%" + ref.suffix}`
            : ref ? sql`false`
              : or(eq(auditEvents.target_id, rawTarget), sql`${auditEvents.id}::text = ${rawTarget}`,
                   sql`coalesce(${auditEvents.detail}->>'case_id', ${auditEvents.detail}->>'caseId', '') = ${rawTarget}`)
    : undefined;
  const fromDate = filters.from ? new Date(`${filters.from}T00:00:00+07:00`) : undefined;
  const toDate = filters.to ? new Date(new Date(`${filters.to}T00:00:00+07:00`).getTime() + 86400000) : undefined;

  const rows = await db.select().from(auditEvents)
    .where(and(
      // Luôn áp dụng ở SQL trước phân trang, kể cả khi client lọc action trực tiếp.
      sql`left(${auditEvents.action}, 6) <> 'drill_'`,
      sql`left(${auditEvents.action}, 15) <> 'security_drill_'`,
      sql`${auditEvents.target_type} <> 'drill_assignment'`,
      sql`${auditEvents.target_type} <> 'security_drill_run'`,
      sql`NOT (${auditEvents.target_type} = 'ai_task' AND (${auditEvents.target_id} = 'drill_red_generation' OR left(${auditEvents.target_id}, 11) = 'drill_blue_'))`,
      sql`left(coalesce(${auditEvents.detail}->>'task_type', ''), 11) <> 'drill_blue_'`,
      sql`${auditEvents.target_type} <> 'security_drill_scenario'`,
      sql`coalesce(${auditEvents.detail}->>'task_type', '') NOT IN ('training_feedback', 'persona', 'drill_red_generation')`,
      sql`coalesce(${auditEvents.detail}->>'scope', '') <> 'practice'`,
      filters.actor ? eq(auditEvents.actor, filters.actor) : undefined,
      filters.action ? eq(auditEvents.action, filters.action) : undefined,
      targetCondition,
      fromDate ? gte(auditEvents.created_at, fromDate) : undefined,
      toDate ? lt(auditEvents.created_at, toDate) : undefined,
    ))
    .orderBy(desc(auditEvents.created_at), desc(auditEvents.id))
    .offset((filters.page - 1) * 50).limit(51);
  return { events: rows.slice(0, 50), hasNext: rows.length > 50 };
}

/** Chỉ route admin gọi; không nhận bộ lọc từ client. */
export async function getDrillAuditEvents() {
  const rows = await db.select({ action: auditEvents.action, created_at: auditEvents.created_at })
    .from(auditEvents).where(or(sql`left(${auditEvents.action}, 6) = 'drill_'`, sql`left(${auditEvents.action}, 15) = 'security_drill_'`,
      and(eq(auditEvents.target_type, 'ai_task'), eq(auditEvents.target_id, 'drill_red_generation'))))
    .orderBy(desc(auditEvents.created_at), desc(auditEvents.id)).limit(50);
  return rows.map((row) => ({ ...row, created_at: row.created_at.toISOString() }));
}
