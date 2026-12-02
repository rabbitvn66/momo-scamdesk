import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { db } from "../client";
import { auditEvents, drillAssignments } from "../schema";
import {
  AssignmentResultSchema,
  TRAINING_SCENARIO_VERSION,
  type TrainingChoice,
  type TrainingReveal,
} from "@/lib/sim/training-schema";

export type DrillAssignment = typeof drillAssignments.$inferSelect;

export async function getDrillAssignment(id: string): Promise<DrillAssignment | null> {
  const rows = await db.select().from(drillAssignments).where(eq(drillAssignments.id, id)).limit(1);
  return rows[0] ?? null;
}

/** Payload tối thiểu cho analyst; không lộ người giao, kịch bản hay kết quả. */
export async function getWorkNotice(analystId: string) {
  const rows = await db.select({ id: drillAssignments.id }).from(drillAssignments)
    .where(and(
      eq(drillAssignments.scenario_version, TRAINING_SCENARIO_VERSION),
      or(
        eq(drillAssignments.status, "pending"),
        and(eq(drillAssignments.status, "in_progress"), sql`${drillAssignments.result}->>'analyst_id' = ${analystId}`),
      ),
    ))
    .orderBy(asc(drillAssignments.created_at), asc(drillAssignments.id)).limit(1);
  return { assignment: rows[0] ?? null };
}

export async function listDrillAssignments() {
  const rows = await db.select().from(drillAssignments)
    .orderBy(desc(drillAssignments.created_at), desc(drillAssignments.id)).limit(100);
  return rows.map((row) => {
    const result = row.status === "completed" ? AssignmentResultSchema.safeParse(row.result) : null;
    return {
      id: row.id,
      scenario_version: row.scenario_version,
      status: row.status,
      created_at: row.created_at.toISOString(),
      started_at: row.started_at?.toISOString() ?? null,
      completed_at: row.completed_at?.toISOString() ?? null,
      result: result?.success ? result.data : null,
      is_synthetic: true as const,
    };
  });
}

export async function createDrillAssignment(adminId: string) {
  return db.transaction(async (tx) => {
    const [assignment] = await tx.insert(drillAssignments).values({
      scenario_version: TRAINING_SCENARIO_VERSION,
      created_by: adminId,
    }).returning();
    if (!assignment) throw new Error("Không tạo được yêu cầu.");
    await tx.insert(auditEvents).values({
      actor: "system", action: "drill_created", target_type: "drill_assignment", target_id: assignment.id,
      detail: { admin_id: adminId, scenario_version: TRAINING_SCENARIO_VERSION },
    });
    return assignment;
  });
}

export async function cancelDrillAssignment(id: string, adminId: string) {
  return db.transaction(async (tx) => {
    const [assignment] = await tx.update(drillAssignments).set({ status: "cancelled" })
      .where(and(eq(drillAssignments.id, id), eq(drillAssignments.status, "pending"))).returning();
    if (!assignment) return null;
    await tx.insert(auditEvents).values({
      actor: "system", action: "drill_cancelled", target_type: "drill_assignment", target_id: id,
      detail: { admin_id: adminId },
    });
    return assignment;
  });
}

/** Claim atomically: a cancellation or competing start cannot resurrect the request. */
export async function startDrillAssignment(id: string, analystId: string) {
  return db.transaction(async (tx) => {
    const [assignment] = await tx.update(drillAssignments).set({
      status: "in_progress", started_at: new Date(), result: { analyst_id: analystId, choices: [] },
    }).where(and(eq(drillAssignments.id, id), eq(drillAssignments.status, "pending"),
      eq(drillAssignments.scenario_version, TRAINING_SCENARIO_VERSION))).returning();
    if (!assignment) return null;
    await tx.insert(auditEvents).values({
      actor: "analyst", action: "drill_started", target_type: "drill_assignment", target_id: id,
      detail: { analyst_id: analystId },
    });
    return assignment;
  });
}

/** Compare-and-swap persisted choices: a signed token can advance exactly once. */
export async function advanceDrillAssignment(
  id: string,
  analystId: string,
  previousChoices: TrainingChoice[],
  choices: TrainingChoice[],
  reveal?: TrainingReveal,
) {
  return db.transaction(async (tx) => {
    const previous = { analyst_id: analystId, choices: previousChoices };
    const [assignment] = await tx.update(drillAssignments).set({
      result: { analyst_id: analystId, choices, ...(reveal ?? {}) },
      ...(reveal ? { status: "completed" as const, completed_at: new Date() } : {}),
    }).where(and(
      eq(drillAssignments.id, id),
      eq(drillAssignments.status, "in_progress"),
      sql`${drillAssignments.result} = ${JSON.stringify(previous)}::jsonb`,
    )).returning();
    if (!assignment) return null;
    await tx.insert(auditEvents).values({
      actor: "analyst", action: reveal ? "drill_completed" : "drill_choice_recorded",
      target_type: "drill_assignment", target_id: id,
      detail: { turn: choices.length, ...(reveal ? { score: reveal.score, feedback_source: reveal.feedback_source } : {}) },
    });
    return assignment;
  });
}
