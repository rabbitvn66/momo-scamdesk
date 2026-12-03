import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { auditEvents, drillAssignments, securityDrillRuns, securityDrillScenarios } from "@/lib/db/schema";
import { TRAINING_SCENARIO_VERSION } from "@/lib/sim/training-schema";
import { generateDrillVariants } from "@/lib/sim/drill-variant";
import { generateMixedPlan, classifyDetection, type MixedGroup } from "@/lib/sim/mixed-drill";
import { DetectionSchema, ExecutionClaimSchema, TruthSchema, type Detection } from "@/lib/sim/mixed-drill-schema";
const reportCapacity = 4; // Two positive and two negative reports from the synthetic catalog.

export async function listSecurityDrillRuns() {
  return db.select({ id: securityDrillRuns.id, status: securityDrillRuns.status, created_at: securityDrillRuns.created_at })
    .from(securityDrillRuns).orderBy(desc(securityDrillRuns.created_at)).limit(50);
}

/** Existing staff assignment flow is reused; all writes and audit share one transaction. */
export async function createSecurityDrillRun(adminId: string, quantity: number, mode: "helpdesk" | "mixed" = "helpdesk", selectedGroups?: MixedGroup[]) {
  if (!Number.isInteger(quantity) || quantity < (mode === "mixed" ? 3 : 1) || quantity > 5) throw new Error("Số tình huống không hợp lệ.");
  const groups: MixedGroup[] = mode === "mixed" ? selectedGroups ?? (quantity >= 4
    ? ["helpdesk", "transfer_precheck", "security_event", "scam_report"] : ["helpdesk", "transfer_precheck", "security_event"]) : ["helpdesk"];
  if (!groups.length || new Set(groups).size !== groups.length || groups.length > quantity || (mode === "mixed" && groups.length < 2)) throw new Error("Nhóm tình huống không hợp lệ.");
  const planned = Array.from({ length: quantity }, (_, index) => groups[index % groups.length]);
  if (planned.filter(type => type === "scam_report").length > reportCapacity) throw new Error("Số báo cáo giả lập vượt danh mục đã duyệt.");
  const helpdeskCount = planned.filter(type => type === "helpdesk").length;
  const generated = helpdeskCount ? await generateDrillVariants(helpdeskCount) : null;
  const mixedTypes = planned.filter((type): type is Exclude<MixedGroup, "helpdesk"> => type !== "helpdesk");
  const mixed = mixedTypes.length ? await generateMixedPlan(mixedTypes) : null;
  return db.transaction(async tx => {
    const [run] = await tx.insert(securityDrillRuns).values({ created_by: adminId }).returning();
    if (!run) throw new Error("Không tạo được đợt");
    if (generated) await tx.insert(securityDrillScenarios).values(generated.variants.map(variant => ({
      run_id: run.id, type: "helpdesk" as const, input: { scenario_version: TRAINING_SCENARIO_VERSION, variant },
      ground_truth: { rubric_version: "staff_rubric.v1" },
      ai_result: { generator_status: generated.aiStatus, reason: generated.reason },
    })));
    if (mixed) await tx.insert(securityDrillScenarios).values(mixed.entries.map(entry => ({
      run_id: run.id, type: entry.input.kind, input: entry.input,
      ground_truth: { truth: entry.truth, fixture_id: entry.fixtureId },
      ai_result: { generator_status: mixed.aiStatus, reason: mixed.reason },
    })));
    await tx.insert(auditEvents).values({ actor: "system", action: "security_drill_created", target_type: "security_drill_run", target_id: run.id, detail: { admin_id: adminId, quantity, mode, groups } });
    return run;
  });
}

export async function activateSecurityDrillRun(id: string, adminId: string) {
  return db.transaction(async tx => {
    const [run] = await tx.update(securityDrillRuns).set({ status: "active", started_at: new Date() })
      .where(and(eq(securityDrillRuns.id, id), eq(securityDrillRuns.status, "draft"))).returning();
    if (!run) return null;
    const scenarios = await tx.select({ id: securityDrillScenarios.id, type: securityDrillScenarios.type }).from(securityDrillScenarios)
      .where(and(eq(securityDrillScenarios.run_id, id), eq(securityDrillScenarios.status, "pending")));
    if (!scenarios.length) throw new Error("Không có tình huống");
    for (const scenario of scenarios) {
      // Non-Helpdesk scenarios await an explicit Blue evaluation step. No alert is queued until detection.
      if (scenario.type !== "helpdesk") continue;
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
      if (scenario.status === "queued" || scenario.status === "in_progress" || (run.started_at && scenario.status === "pending")) {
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
    result: drillAssignments.result, id: drillAssignments.id, aiResult: securityDrillScenarios.ai_result,
    scenarioId: securityDrillScenarios.id, type: securityDrillScenarios.type, detection: securityDrillScenarios.detection,
    groundTruth: securityDrillScenarios.ground_truth })
    .from(securityDrillScenarios).leftJoin(drillAssignments, eq(securityDrillScenarios.drill_assignment_id, drillAssignments.id))
    .where(eq(securityDrillScenarios.run_id, id));
  const completed = scenarios.filter(item => item.status === "completed");
  const total = scenarios.length;
  const not_activated = run.started_at ? 0 : scenarios.filter(item => item.status === "pending").length;
  const unprocessed = scenarios.filter(item => item.status === "missed").length;
  const terminal = run.status === "ended" || run.status === "completed";
  const matrix = { TP: 0, TN: 0, FP: 0, FN: 0, inconclusive: 0, error: 0 };
  const blue_ai = { success: 0, cached: 0, fallback: 0, timeout: 0, error: 0, not_requested: 0 };
  const reviews: { id: string; type: string; decision: string; response_ms: number; wait_ms: number | null }[] = [];
  const assessments: { id: string; type: string; fixture_id: string | null; detected: boolean; classification: string; ai_status: string; ai_reason: string | null; duration_ms: number; summary: string; evidence: string[];
    ai_steps?: Detection["ai_steps"]; tactic_similarity?: Detection["tactic_similarity"]; counter_evidence?: string[] }[] = [];
  if (terminal) for (const item of scenarios) {
    if (item.type === "helpdesk") continue;
    if (item.status === "error") { matrix.error++; blue_ai.error++; continue; }
    const parsed = DetectionSchema.safeParse(item.detection);
    if (!parsed.success) continue; // Never count an unexecuted/aborted scenario as an FN.
    const truth = TruthSchema.safeParse(item.groundTruth && typeof item.groundTruth === "object" && "truth" in item.groundTruth ? item.groundTruth.truth : null);
    const value = parsed.data;
    const classification = truth.success ? classifyDetection(truth.data, value) : "inconclusive";
    matrix[classification]++;
    blue_ai[value.ai_status]++;
    const fixtureId = item.groundTruth && typeof item.groundTruth === "object" && "fixture_id" in item.groundTruth && typeof item.groundTruth.fixture_id === "string"
      ? item.groundTruth.fixture_id : null;
    assessments.push({ id: item.scenarioId, type: item.type, fixture_id: fixtureId, detected: value.detected, classification,
      ai_status: value.ai_status, ai_reason: value.ai_reason, duration_ms: value.duration_ms, summary: value.summary, evidence: value.evidence,
      ai_steps: value.ai_steps, tactic_similarity: value.tactic_similarity, counter_evidence: value.counter_evidence });
    if (value.review?.completed_at && value.review.decision) reviews.push({ id: item.scenarioId, type: item.type,
      decision: value.review.decision, response_ms: Math.max(0, Date.parse(value.review.completed_at) - Date.parse(value.review.claimed_at)),
      wait_ms: value.queued_at ? Math.max(0, Date.parse(value.review.claimed_at) - Date.parse(value.queued_at)) : null });
  }
  const missed = matrix.FN;
  const rate = (numerator: number, denominator: number) => ({ numerator, denominator, value: denominator ? numerator / denominator : null });
  const analysis = run.status === "active" ? scenarios.filter(item => item.type !== "helpdesk" && item.status === "pending").map(item => {
    const claim = ExecutionClaimSchema.safeParse(item.detection);
    return { id: item.scenarioId, busy: claim.success && Date.now() - Date.parse(claim.data.started_at) < 120_000 };
  }) : [];
  const error = scenarios.filter(item => item.status === "error").length;
  const generatorStatus = (status: string) => scenarios.filter(item => item.aiResult && typeof item.aiResult === "object" &&
    "generator_status" in item.aiResult && item.aiResult.generator_status === status).length;
  const generatorReason = (reason: string) => scenarios.filter(item => item.aiResult && typeof item.aiResult === "object" &&
    "reason" in item.aiResult && item.aiResult.reason === reason).length;
  return { id: run.id, status: run.status, created_at: run.created_at, started_at: run.started_at, ended_at: run.ended_at,
    analysis,
    progress: { total, awaiting_analysis: analysis.length, pending: scenarios.filter(item => item.status === "queued").length, in_progress: scenarios.filter(item => item.status === "in_progress").length, completed: completed.length,
      not_activated, unprocessed, missed, error },
    results: terminal ? { completed: completed.length, unprocessed,
      not_activated, missed, error, matrix, blue_ai, assessments, reviews,
      distribution: scenarios.reduce<Record<string, number>>((counts, scenario) => { counts[scenario.type] = (counts[scenario.type] ?? 0) + 1; return counts; }, {}),
      rates: { precision: rate(matrix.TP, matrix.TP + matrix.FP), recall: rate(matrix.TP, matrix.TP + matrix.FN),
        detection: rate(matrix.TP, matrix.TP + matrix.FN), false_positive: rate(matrix.FP, matrix.FP + matrix.TN), miss: rate(matrix.FN, matrix.TP + matrix.FN) },
      red_ai: { success: generatorStatus("success"), cached: generatorStatus("cached"),
        fallback: generatorStatus("fallback") - generatorReason("timeout") - generatorReason("provider_error") - generatorReason("invalid_output"),
        timeout: generatorReason("timeout"), error: generatorReason("provider_error") + generatorReason("invalid_output") },
      scores: completed.filter(item => item.id).map(item => ({ id: item.id!,
        score: typeof item.result === "object" && item.result !== null && "score" in item.result && typeof item.result.score === "number" ? item.result.score : null,
        response_ms: item.startedAt && item.completedAt ? item.completedAt.getTime() - item.startedAt.getTime() : null })) } : null };
}
