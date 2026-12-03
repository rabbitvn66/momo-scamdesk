import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, notInArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { auditEvents, drillAssignments, securityDrillRuns, securityDrillScenarios } from "@/lib/db/schema";
import { evaluateMixedInput } from "@/lib/sim/mixed-drill";
import { DetectionSchema, ExecutionClaimSchema, type Detection, type WorkItem, type WorkQueue } from "@/lib/sim/mixed-drill-schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const terminalStatuses = ["completed", "missed", "error"] as const;

/** Caller holds the run row lock; all writers use the same lock order. */
async function finishRunIfReady(tx: Tx, runId: string) {
  const [unfinished] = await tx.select({ id: securityDrillScenarios.id }).from(securityDrillScenarios)
    .where(and(eq(securityDrillScenarios.run_id, runId), notInArray(securityDrillScenarios.status, [...terminalStatuses]))).limit(1);
  if (!unfinished) {
    const [run] = await tx.update(securityDrillRuns).set({ status: "completed", ended_at: new Date() })
      .where(and(eq(securityDrillRuns.id, runId), eq(securityDrillRuns.status, "active"))).returning({ id: securityDrillRuns.id });
    if (run) await tx.insert(auditEvents).values({ actor: "system", action: "security_drill_completed",
      target_type: "security_drill_run", target_id: run.id, detail: { reason: "all_scenarios_terminal" } });
  }
}

/** Claim in DB, release the sole connection before calling AI, and compare the claim again before persisting. */
export async function evaluateDrillScenario(runId: string, scenarioId: string, adminId: string) {
  const claimId = randomUUID();
  const claimed = await db.transaction(async tx => {
    const [run] = await tx.select({ status: securityDrillRuns.status }).from(securityDrillRuns)
      .where(eq(securityDrillRuns.id, runId)).for("update");
    if (run?.status !== "active") return null;
    const [scenario] = await tx.select({ type: securityDrillScenarios.type, input: securityDrillScenarios.input,
      detection: securityDrillScenarios.detection }).from(securityDrillScenarios)
      .where(and(eq(securityDrillScenarios.id, scenarioId), eq(securityDrillScenarios.run_id, runId),
        eq(securityDrillScenarios.status, "pending"))).limit(1);
    if (!scenario || !["transfer_precheck", "security_event", "scam_report"].includes(scenario.type)) return null;
    const previous = ExecutionClaimSchema.safeParse(scenario.detection);
    if (previous.success && Date.now() - Date.parse(previous.data.started_at) < 120_000) return null;
    const checkpoint = previous.success ? previous.data.checkpoint : undefined;
    await tx.update(securityDrillScenarios).set({ detection: { execution: "running", claim_id: claimId, started_at: new Date().toISOString(),
      ...(checkpoint ? { checkpoint } : {}) } })
      .where(eq(securityDrillScenarios.id, scenarioId));
    return { input: scenario.input, checkpoint };
  });
  if (!claimed) return false;
  let detection: Detection | null = null;
  try { detection = await evaluateMixedInput(claimed.input, "run:" + runId + ":scenario:" + scenarioId, {
    checkpoint: claimed.checkpoint,
    onCheckpoint: async checkpoint => {
      const saved = await db.transaction(async tx => {
        const [run] = await tx.select({ status: securityDrillRuns.status }).from(securityDrillRuns)
          .where(eq(securityDrillRuns.id, runId)).for("update");
        if (run?.status !== "active") return false;
        const [scenario] = await tx.select({ detection: securityDrillScenarios.detection }).from(securityDrillScenarios)
          .where(and(eq(securityDrillScenarios.id, scenarioId), eq(securityDrillScenarios.run_id, runId),
            eq(securityDrillScenarios.status, "pending"))).limit(1);
        const current = ExecutionClaimSchema.safeParse(scenario?.detection);
        if (!current.success || current.data.claim_id !== claimId) return false;
        await tx.update(securityDrillScenarios).set({ detection: { ...current.data, checkpoint } })
          .where(eq(securityDrillScenarios.id, scenarioId));
        return true;
      });
      if (!saved) throw new Error("Scenario claim expired before extraction checkpoint.");
    },
  }); }
  catch { /* A failed execution is never a detected/missed case. */ }
  return db.transaction(async tx => {
    const [run] = await tx.select({ status: securityDrillRuns.status }).from(securityDrillRuns)
      .where(eq(securityDrillRuns.id, runId)).for("update");
    if (run?.status !== "active") return false;
    const [scenario] = await tx.select({ detection: securityDrillScenarios.detection }).from(securityDrillScenarios)
      .where(and(eq(securityDrillScenarios.id, scenarioId), eq(securityDrillScenarios.run_id, runId),
        eq(securityDrillScenarios.status, "pending"))).limit(1);
    const current = ExecutionClaimSchema.safeParse(scenario?.detection);
    if (!current.success || current.data.claim_id !== claimId) return false;
    const status = !detection ? "error" : detection.detected ? "queued" : "completed";
    await tx.update(securityDrillScenarios).set({ status, detection: detection ? { ...detection, ...(status === "queued" ? { queued_at: new Date().toISOString() } : {}) } : { execution: "error", reason: "evaluation_failed" },
      completed_at: status === "queued" ? null : new Date() }).where(eq(securityDrillScenarios.id, scenarioId));
    await tx.insert(auditEvents).values({ actor: "system", action: "security_drill_evaluated", target_type: "security_drill_scenario",
      target_id: scenarioId, detail: { admin_id: adminId, run_id: runId, status, ai_status: detection?.ai_status ?? "error" } });
    await finishRunIfReady(tx, runId);
    return true;
  });
}

const typeForQueue = { investigation: ["transfer_precheck", "scam_report"], security: ["security_event"], helpdesk: ["helpdesk"] } as const;

/** Analyst DTO: no raw input, ground truth, run identity, generator metadata or score. */
export async function listWorkItems(queue: WorkQueue, analystId: string): Promise<WorkItem[]> {
  const rows = await db.select({ id: securityDrillScenarios.id, status: securityDrillScenarios.status,
    detection: securityDrillScenarios.detection, assignmentId: drillAssignments.id, assignmentStatus: drillAssignments.status,
    assignmentResult: drillAssignments.result }).from(securityDrillScenarios)
    .innerJoin(securityDrillRuns, eq(securityDrillRuns.id, securityDrillScenarios.run_id))
    .leftJoin(drillAssignments, eq(drillAssignments.id, securityDrillScenarios.drill_assignment_id))
    .where(and(eq(securityDrillRuns.status, "active"), inArray(securityDrillScenarios.type, [...typeForQueue[queue]]),
      inArray(securityDrillScenarios.status, ["queued", "in_progress"])))
    .orderBy(asc(securityDrillScenarios.created_at), asc(securityDrillScenarios.id)).limit(100);
  const items: WorkItem[] = [];
  for (const row of rows) {
    if (row.status !== "queued" && row.status !== "in_progress") continue;
    if (queue === "helpdesk") {
      if (!row.assignmentId || (row.assignmentStatus !== "pending" && row.assignmentStatus !== "in_progress")) continue;
      const assigned = row.assignmentResult && typeof row.assignmentResult === "object" && "analyst_id" in row.assignmentResult
        ? row.assignmentResult.analyst_id : null;
      if (row.status === "in_progress" && assigned !== analystId) continue;
      items.push({ id: row.id, status: row.status, summary: "Yêu cầu hỗ trợ nội bộ cần xem xét.", evidence: [],
        can_resolve: false, assignment_id: row.assignmentId, priority: null, assignee: typeof assigned === "string" ? assigned : null });
      continue;
    }
    const parsed = DetectionSchema.safeParse(row.detection);
    if (!parsed.success || !parsed.data.detected) continue;
    if (row.status === "in_progress" && parsed.data.review?.analyst_id !== analystId) continue;
    items.push({ id: row.id, status: row.status, summary: parsed.data.summary, evidence: parsed.data.evidence,
      can_resolve: row.status === "in_progress" && parsed.data.review?.analyst_id === analystId, assignment_id: null,
      priority: parsed.data.severity, assignee: parsed.data.review?.analyst_id ?? null, synthetic_label: "Dữ liệu giả lập" });
  }
  return items;
}

export async function advanceWorkItem(id: string, analystId: string, action: "claim" | "resolve", decision?: "needs_review" | "cleared") {
  return db.transaction(async tx => {
    const [link] = await tx.select({ runId: securityDrillScenarios.run_id }).from(securityDrillScenarios)
      .where(eq(securityDrillScenarios.id, id)).limit(1);
    if (!link) return false;
    const [run] = await tx.select({ status: securityDrillRuns.status }).from(securityDrillRuns)
      .where(eq(securityDrillRuns.id, link.runId)).for("update");
    if (run?.status !== "active") return false;
    const [row] = await tx.select({ type: securityDrillScenarios.type, status: securityDrillScenarios.status,
      detection: securityDrillScenarios.detection }).from(securityDrillScenarios)
      .where(eq(securityDrillScenarios.id, id)).limit(1);
    if (!row || !["transfer_precheck", "security_event", "scam_report"].includes(row.type)) return false;
    const parsed = DetectionSchema.safeParse(row.detection);
    if (!parsed.success || !parsed.data.detected) return false;
    const now = new Date();
    let review: NonNullable<Detection["review"]>;
    if (action === "claim") {
      if (row.status !== "queued" || parsed.data.review) return false;
      review = { analyst_id: analystId, claimed_at: now.toISOString() };
    } else {
      if (row.status !== "in_progress" || parsed.data.review?.analyst_id !== analystId || !decision) return false;
      review = { ...parsed.data.review, decision, completed_at: now.toISOString() };
    }
    await tx.update(securityDrillScenarios).set({ status: action === "claim" ? "in_progress" : "completed",
      detection: { ...parsed.data, review }, completed_at: action === "resolve" ? now : null })
      .where(eq(securityDrillScenarios.id, id));
    await tx.insert(auditEvents).values({ actor: "analyst",
      action: action === "claim" ? "security_drill_work_claimed" : "security_drill_work_completed",
      target_type: "security_drill_scenario", target_id: id,
      detail: { analyst_id: analystId, run_id: link.runId, ...(decision ? { decision } : {}) } });
    await finishRunIfReady(tx, link.runId);
    return true;
  });
}
