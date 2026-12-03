import { and, desc, eq, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../client";
import { auditEvents } from "../schema";

export const AdminDrillAuditFilterSchema = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  assignmentId: z.string().uuid().optional(),
});

const PAGE_SIZE = 50;

/** Admin-only read model; raw audit detail is deliberately not selected. */
export async function listAdminDrillAudit(input: z.infer<typeof AdminDrillAuditFilterSchema>) {
  const { page, assignmentId } = AdminDrillAuditFilterSchema.parse(input);
  const rows = await db.select({
    id: auditEvents.id, action: auditEvents.action, target_type: auditEvents.target_type,
    target_id: auditEvents.target_id, created_at: auditEvents.created_at,
  }).from(auditEvents).where(and(
    or(sql`left(${auditEvents.action}, 6) = 'drill_'`, sql`left(${auditEvents.action}, 15) = 'security_drill_'`,
      and(eq(auditEvents.target_type, 'ai_task'), eq(auditEvents.target_id, 'drill_red_generation'))),
    assignmentId ? and(eq(auditEvents.target_type, "drill_assignment"), eq(auditEvents.target_id, assignmentId)) : undefined,
  )).orderBy(desc(auditEvents.created_at), desc(auditEvents.id))
    .offset((page - 1) * PAGE_SIZE).limit(PAGE_SIZE + 1);
  return {
    events: rows.slice(0, PAGE_SIZE).map(row => ({
      id: row.id, action: row.target_type === 'ai_task' && row.target_id === 'drill_red_generation' ? 'drill_red_generated' : row.action, created_at: row.created_at.toISOString(),
      assignment_id: row.target_type === "drill_assignment" && z.string().uuid().safeParse(row.target_id).success ? row.target_id : null,
    })),
    hasNext: rows.length > PAGE_SIZE,
  };
}
