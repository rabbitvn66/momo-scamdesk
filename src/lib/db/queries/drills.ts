import { and, asc, desc, eq, notExists, notInArray, or, sql } from "drizzle-orm";
import { db } from "../client";
import { auditEvents, drillAssignments, securityDrillRuns, securityDrillScenarios } from "../schema";
import {
  TRAINING_SCENARIO_VERSION,
  type TrainingChoice,
  type TrainingReveal,
} from "@/lib/sim/training-schema";

import { serializeAdminAssignment } from "@/lib/admin/drill-view";
import { DrillVariantSchema, type DrillVariant } from "@/lib/sim/drill-variant";

export type DrillAssignment = typeof drillAssignments.$inferSelect;

export async function getDrillAssignment(id: string): Promise<DrillAssignment | null> {
  const rows = await db.select().from(drillAssignments).where(eq(drillAssignments.id, id)).limit(1);
  return rows[0] ?? null;
}

/** A completed assignment in an active batch must not reveal the shared rubric. */
export async function isDrillBatchActive(id: string): Promise<boolean> {
  const [row] = await db.select({ status: securityDrillRuns.status }).from(securityDrillScenarios)
    .innerJoin(securityDrillRuns, eq(securityDrillRuns.id, securityDrillScenarios.run_id))
    .where(eq(securityDrillScenarios.drill_assignment_id, id)).limit(1);
  return row?.status === "active";
}

export async function getDrillVariantForAssignment(id: string): Promise<DrillVariant | null> {
  const [scenario] = await db.select({ input: securityDrillScenarios.input }).from(securityDrillScenarios)
    .where(eq(securityDrillScenarios.drill_assignment_id, id)).limit(1);
  if (!scenario) return null;
  if (!scenario.input || typeof scenario.input !== "object")
    throw new Error("Tình huống diễn tập thiếu dữ liệu đã lưu.");
  if (!("variant" in scenario.input)) {
    // Preserve pre-variant Helpdesk assignments without rewriting stored history.
    if ("scenario_version" in scenario.input && scenario.input.scenario_version === TRAINING_SCENARIO_VERSION) return null;
    throw new Error("Tình huống diễn tập thiếu biến thể đã lưu.");
  }
  return DrillVariantSchema.parse(scenario.input.variant);
}

/** Admin projection reads run state in the same query as assignment data. */
export async function getAdminDrillAssignment(id: string) {
  const [row] = await db.select({ assignment: drillAssignments, runStatus: securityDrillRuns.status })
    .from(drillAssignments)
    .leftJoin(securityDrillScenarios, eq(securityDrillScenarios.drill_assignment_id, drillAssignments.id))
    .leftJoin(securityDrillRuns, eq(securityDrillRuns.id, securityDrillScenarios.run_id))
    .where(eq(drillAssignments.id, id)).limit(1);
  return row ? serializeAdminAssignment(row.assignment, row.runStatus) : null;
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
  const rows = await db.select({ assignment: drillAssignments, runStatus: securityDrillRuns.status })
    .from(drillAssignments)
    .leftJoin(securityDrillScenarios, eq(securityDrillScenarios.drill_assignment_id, drillAssignments.id))
    .leftJoin(securityDrillRuns, eq(securityDrillRuns.id, securityDrillScenarios.run_id))
    .orderBy(desc(drillAssignments.created_at), desc(drillAssignments.id)).limit(100);
  return rows.map(row => serializeAdminAssignment(row.assignment, row.runStatus));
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
      .where(and(eq(drillAssignments.id, id), eq(drillAssignments.status, "pending"),
        notExists(tx.select({ id: securityDrillScenarios.id }).from(securityDrillScenarios)
          .where(eq(securityDrillScenarios.drill_assignment_id, id))))).returning();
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
    const [scenario] = await tx.select({ id: securityDrillScenarios.id, runId: securityDrillScenarios.run_id })
      .from(securityDrillScenarios).where(eq(securityDrillScenarios.drill_assignment_id, id)).limit(1);
    if (scenario) {
      const [run] = await tx.select({ status: securityDrillRuns.status }).from(securityDrillRuns)
        .where(eq(securityDrillRuns.id, scenario.runId)).for("update");
      if (run?.status !== "active") return null;
    }
    const [assignment] = await tx.update(drillAssignments).set({
      status: "in_progress", started_at: new Date(), result: { analyst_id: analystId, choices: [] },
    }).where(and(eq(drillAssignments.id, id), eq(drillAssignments.status, "pending"),
      eq(drillAssignments.scenario_version, TRAINING_SCENARIO_VERSION))).returning();
    if (!assignment) return null;
    if (scenario) await tx.update(securityDrillScenarios).set({ status: "in_progress" })
      .where(and(eq(securityDrillScenarios.id, scenario.id), eq(securityDrillScenarios.status, "queued")));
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
    const [scenario] = await tx.select({ id: securityDrillScenarios.id, runId: securityDrillScenarios.run_id })
      .from(securityDrillScenarios).where(eq(securityDrillScenarios.drill_assignment_id, id)).limit(1);
    if (scenario) {
      const [run] = await tx.select({ status: securityDrillRuns.status }).from(securityDrillRuns)
        .where(eq(securityDrillRuns.id, scenario.runId)).for("update");
      if (run?.status !== "active") return null;
    }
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
    if (scenario && reveal) {
      await tx.update(securityDrillScenarios).set({ status: "completed", completed_at: assignment.completed_at })
        .where(and(eq(securityDrillScenarios.id, scenario.id), eq(securityDrillScenarios.status, "in_progress")));
      const [unfinished] = await tx.select({ id: securityDrillScenarios.id }).from(securityDrillScenarios)
        .where(and(eq(securityDrillScenarios.run_id, scenario.runId),
          notInArray(securityDrillScenarios.status, ["completed", "missed", "error"]))).limit(1);
      if (!unfinished) {
        const [completedRun] = await tx.update(securityDrillRuns).set({ status: "completed", ended_at: new Date() })
          .where(and(eq(securityDrillRuns.id, scenario.runId), eq(securityDrillRuns.status, "active"))).returning({ id: securityDrillRuns.id });
        if (completedRun) await tx.insert(auditEvents).values({ actor: "system", action: "security_drill_completed",
          target_type: "security_drill_run", target_id: completedRun.id, detail: { reason: "all_scenarios_terminal" } });
      }
    }
    await tx.insert(auditEvents).values({
      actor: "analyst", action: reveal ? "drill_completed" : "drill_choice_recorded",
      target_type: "drill_assignment", target_id: id,
      detail: { turn: choices.length, ...(reveal ? { score: reveal.score, feedback_source: reveal.feedback_source } : {}) },
    });
    return assignment;
  });
}
