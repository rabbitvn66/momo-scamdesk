import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { auditEvents, drillAssignments, securityDrillRuns, securityDrillScenarios } from "@/lib/db/schema";
import { TRAINING_SCENARIO_VERSION } from "@/lib/sim/training-schema";
import { generateDrillVariants } from "@/lib/sim/drill-variant";

export async function listSecurityDrillRuns() {
  return db.select({ id: securityDrillRuns.id, status: securityDrillRuns.status, created_at: securityDrillRuns.created_at })
    .from(securityDrillRuns).orderBy(desc(securityDrillRuns.created_at)).limit(50);
}

/** Existing staff assignment flow is reused; all writes and audit share one transaction. */
export async function createSecurityDrillRun(adminId: string, quantity: number) {
  const generated = await generateDrillVariants(quantity);
  return db.transaction(async tx => {
    const [run] = await tx.insert(securityDrillRuns).values({ created_by: adminId }).returning();
    if (!run) throw new Error("Không tạo được đợt");
    await tx.insert(securityDrillScenarios).values(generated.variants.map(variant => ({
      run_id: run.id, type: "helpdesk" as const, input: { scenario_version: TRAINING_SCENARIO_VERSION, variant },
      ground_truth: { rubric_version: "staff_rubric.v1" },
      ai_result: { generator_status: generated.aiStatus, reason: generated.reason },
    })));
    await tx.insert(auditEvents).values({ actor: "system", action: "security_drill_created", target_type: "security_drill_run", target_id: run.id, detail: { admin_id: adminId, quantity } });
    return run;
  });
}

export async function activateSecurityDrillRun(id: string, adminId: string) {
  return db.transaction(async tx => {
    const [run] = await tx.update(securityDrillRuns).set({ status: "active", started_at: new Date() })
      .where(and(eq(securityDrillRuns.id, id), eq(securityDrillRuns.status, "draft"))).returning();
    if (!run) return null;
    const scenarios = await tx.select({ id: securityDrillScenarios.id }).from(securityDrillScenarios)
      .where(and(eq(securityDrillScenarios.run_id, id), eq(securityDrillScenarios.status, "pending")));
    if (!scenarios.length) throw new Error("Không có tình huống");
    for (const scenario of scenarios) {
      const [assignment] = await tx.insert(drillAssignments).values({ scenario_version: TRAINING_SCENARIO_VERSION, created_by: adminId }).returning();
      if (!assignment) throw new Error("Không kích hoạt được tình huống");
      await tx.update(securityDrillScenarios).set({ status: "queued", drill_assignment_id: assignment.id }).where(eq(securityDrillScenarios.id, scenario.id));
      await tx.insert(auditEvents).values({ actor: "system", action: "drill_created", target_type: "drill_assignment", target_id: assignment.id,
        detail: { admin_id: adminId, run_id: id, scenario_id: scenario.id } });
    }
    await tx.insert(auditEvents).values({ actor: "system", action: "security_drill_activated", target_type: "security_drill_run", target_id: id, detail: { admin_id: adminId, quantity: scenarios.length } });
    return run;
  });
}

export async function endSecurityDrillRun(id: string, adminId: string) {
  return db.transaction(async tx => {
    const [run] = await tx.update(securityDrillRuns).set({ status: "ended", ended_at: new Date() })
      .where(and(eq(securityDrillRuns.id, id), inArray(securityDrillRuns.status, ["draft", "active"]))).returning();
    if (!run) return null;
    const scenarios = await tx.select({ id: securityDrillScenarios.id, status: securityDrillScenarios.status,
      assignmentId: securityDrillScenarios.drill_assignment_id, assignmentStatus: drillAssignments.status,
      assignmentCompletedAt: drillAssignments.completed_at })
      .from(securityDrillScenarios).leftJoin(drillAssignments, eq(securityDrillScenarios.drill_assignment_id, drillAssignments.id))
      .where(eq(securityDrillScenarios.run_id, id));
    for (const scenario of scenarios) {
      if (scenario.assignmentId) {
        await tx.update(drillAssignments).set({ status: "cancelled" })
          .where(and(eq(drillAssignments.id, scenario.assignmentId), inArray(drillAssignments.status, ["pending", "in_progress"])));
      }
      if (scenario.status === "queued" || scenario.status === "in_progress") {
        await tx.update(securityDrillScenarios).set({ status: scenario.assignmentStatus === "completed" ? "completed" : "missed",
          completed_at: scenario.assignmentCompletedAt ?? new Date() })
          .where(eq(securityDrillScenarios.id, scenario.id));
      }
    }
    await tx.insert(auditEvents).values({ actor: "system", action: "security_drill_ended", target_type: "security_drill_run", target_id: id, detail: { admin_id: adminId } });
    return run;
  });
}

/** Projection deliberately omits input and ground_truth, even for admin progress reads. */
export async function getSecurityDrillRun(id: string) {
  const [run] = await db.select().from(securityDrillRuns).where(eq(securityDrillRuns.id, id)).limit(1);
  if (!run) return null;
  const scenarios = await db.select({ status: securityDrillScenarios.status, assignmentStatus: drillAssignments.status,
    startedAt: drillAssignments.started_at, completedAt: drillAssignments.completed_at,
    result: drillAssignments.result, id: drillAssignments.id, aiResult: securityDrillScenarios.ai_result })
    .from(securityDrillScenarios).leftJoin(drillAssignments, eq(securityDrillScenarios.drill_assignment_id, drillAssignments.id))
    .where(eq(securityDrillScenarios.run_id, id));
  const completed = scenarios.filter(item => item.status === "completed");
  const total = scenarios.length;
  const not_activated = scenarios.filter(item => item.status === "pending").length;
  const unprocessed = scenarios.filter(item => item.status === "missed" && item.assignmentStatus === "cancelled").length;
  const missed = scenarios.filter(item => item.status === "missed" && item.assignmentStatus !== "cancelled").length;
  const error = scenarios.filter(item => item.status === "error").length;
  const generatorStatus = (status: string) => scenarios.filter(item => item.aiResult && typeof item.aiResult === "object" &&
    "generator_status" in item.aiResult && item.aiResult.generator_status === status).length;
  return { id: run.id, status: run.status, created_at: run.created_at, started_at: run.started_at, ended_at: run.ended_at,
    progress: { total, pending: scenarios.filter(item => item.status === "queued").length, in_progress: scenarios.filter(item => item.status === "in_progress").length, completed: completed.length,
      not_activated, unprocessed, missed, error },
    results: run.status === "ended" || run.status === "completed" ? { completed: completed.length, unprocessed,
      not_activated, missed, error,
      red_ai: { success: generatorStatus("success"), cached: generatorStatus("cached"), fallback: generatorStatus("fallback") },
      scores: completed.filter(item => item.id).map(item => ({ id: item.id!,
        score: typeof item.result === "object" && item.result !== null && "score" in item.result && typeof item.result.score === "number" ? item.result.score : null,
        response_ms: item.startedAt && item.completedAt ? item.completedAt.getTime() - item.startedAt.getTime() : null })) } : null };
}
