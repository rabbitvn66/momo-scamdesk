import { randomUUID } from "node:crypto";
import { getLabRun, getLabProposal, insertLabRun, insertLabProposal, updateLabRun, updateLabProposal } from "@/lib/db/queries/defense-lab";
import { getDefenseFixture } from "./fixtures";
import { configHash, ENGINE_VERSION, fixtureSetHash } from "./identity";
import { RunSchema, ProposalSchema, type DefenseRun, type DefenseProposal } from "./model";
import { LabInputError, transitionProposal } from "./proposals";
import { claimFixture, finishFixture } from "./lifecycle";
import { runFixture } from "./runner";
import { db } from "@/lib/db/client";
import { securityDrillRuns, securityDrillScenarios } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { DetectionSchema, TruthSchema } from "@/lib/sim/mixed-drill-schema";
import { classifyDetection } from "@/lib/sim/mixed-drill";
import { z } from "zod";

export async function createRun(admin: string, mode: DefenseRun["mode"], ids: string[]) {
  if (new Set(ids).size !== ids.length || ids.length === 0 || ids.length > (mode === "ai" ? 5 : 40))
    throw new LabInputError("Chọn tình huống không trùng; tối đa 5 tình huống cho mỗi lần chạy AI.");
  const fixtures = ids.map(getDefenseFixture);
  if (fixtures.some(fixture => !fixture)) throw new LabInputError("Tình huống không nằm trong bộ đã đăng ký.");
  const now = new Date().toISOString();
  return insertLabRun(RunSchema.parse({ id: randomUUID(), created_by: admin, created_at: now,
    mode, config_hash: configHash(mode), fixture_set_hash: fixtureSetHash(fixtures.map(fixture => fixture!)), engine_version: ENGINE_VERSION,
    fixture_ids: [...ids].sort(), fixture_snapshots: fixtures.map(fixture => fixture!), results: [], active: null,
    history: [{ action: "run_created", admin_id: admin, at: now }], is_synthetic: true }));
}

export async function executeStep(id: string, fixtureId: string, admin: string) {
  const claim = randomUUID();
  const run = await updateLabRun(id, current => claimFixture(current, fixtureId, claim, admin, new Date().toISOString()));
  if (run.active?.claim !== claim) return run;
  const fixture = getDefenseFixture(fixtureId)!;
  const result = await runFixture(fixture, run.mode);
  return updateLabRun(id, current => finishFixture(current, claim, result, admin, new Date().toISOString()));
}

export async function recordProposal(admin: string, input: {
  run_id: string; fixture_id: string; impact: DefenseProposal["impact"]; kind: DefenseProposal["kind"];
  hypothesis: string; recommendation: string;
  drill_source?: { drill_run_id: string; drill_scenario_id: string };
}) {
  const run = await getLabRun(input.run_id);
  const result = run?.results.find(item => item.fixture_id === input.fixture_id);
  if (!result || !["fail", "error", "degraded"].includes(result.status)) throw new LabInputError("Chỉ ghi nhận khoảng trống từ kết quả sai lệch, lỗi hoặc fallback đã lưu.");
  let drillSource: DefenseProposal["drill_source"];
  if (input.drill_source) {
    const [row] = await db.select({ runStatus: securityDrillRuns.status, type: securityDrillScenarios.type,
      groundTruth: securityDrillScenarios.ground_truth,
      detection: securityDrillScenarios.detection }).from(securityDrillScenarios)
      .innerJoin(securityDrillRuns, eq(securityDrillRuns.id, securityDrillScenarios.run_id))
      .where(and(eq(securityDrillScenarios.id, input.drill_source.drill_scenario_id),
        eq(securityDrillRuns.id, input.drill_source.drill_run_id))).limit(1);
    const detection = DetectionSchema.safeParse(row?.detection);
    const truth = z.object({ truth: TruthSchema, fixture_id: z.string() }).safeParse(row?.groundTruth);
    if (!row || !["completed", "ended"].includes(row.runStatus) || row.type !== "transfer_precheck" ||
      !truth.success || truth.data.fixture_id !== input.fixture_id || !detection.success)
      throw new LabInputError("Nguồn diễn tập không khớp tình huống kiểm thử đã lưu.");
    const classification = classifyDetection(truth.data.truth, detection.data);
    if (!["FP", "FN", "inconclusive"].includes(classification) &&
      ["success", "cached", "not_requested"].includes(detection.data.ai_status))
      throw new LabInputError("Tình huống nguồn chưa ghi nhận khoảng trống phòng vệ.");
    drillSource = { ...input.drill_source, classification, ai_status: detection.data.ai_status,
      evidence: detection.data.evidence };
  }
  const now = new Date().toISOString();
  return insertLabProposal(ProposalSchema.parse({ ...input, drill_source: drillSource, id: randomUUID(), created_at: now, status: "open", evidence: result,
    retest_id: null, review_note: null, history: [{ action: "open", admin_id: admin, at: now }], is_synthetic: true }));
}

export async function reviewProposal(id: string, admin: string, input: {
  status: DefenseProposal["status"]; note: string; retest_id?: string;
}) {
  const retest = input.retest_id ? await getLabRun(input.retest_id) : undefined;
  const proposal = await getLabProposal(id);
  const baseline = proposal ? await getLabRun(proposal.run_id) : null;
  if (!baseline) throw new LabInputError("Không tìm thấy bằng chứng baseline.", "not_found");
  return updateLabProposal(id, current => transitionProposal(current, {
    next: input.status, admin, note: input.note, now: new Date().toISOString(), baseline, retest: retest ?? undefined,
  }));
}
