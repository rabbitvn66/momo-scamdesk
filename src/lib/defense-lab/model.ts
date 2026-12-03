import { z } from "zod";
import { FixtureSchema, RiskSchema } from "./fixtures-schema";

export const ModeSchema = z.enum(["rules", "ai"]);
export const ClassificationSchema = z.enum(["TP", "TN", "FP", "FN", "inconclusive", "error"]);
export const VerdictSchema = z.enum(["pass", "fail", "inconclusive", "error", "degraded"]);
export const AssessmentSchema = z.object({
  level: RiskSchema, score: z.number().finite(), signals: z.array(z.object({ code: z.string(), points: z.number(), reason_vi: z.string() })).max(30),
});
export const ResultSchema = z.object({
  fixture_id: z.string(), fixture_hash: z.string(), fixture_version: z.string(),
  status: VerdictSchema, classification: ClassificationSchema,
  baseline: AssessmentSchema.nullable(), actual: AssessmentSchema.nullable(),
  missing_signals: z.array(z.string()), extra_signals: z.array(z.string()),
  ai_status: z.enum(["not_requested", "success", "cached", "fallback", "timeout"]),
  ai_reason: z.string().nullable(), explanation: z.string().max(600).nullable(),
  duration_ms: z.number().nonnegative(), error: z.string().nullable(),
});
export const HistorySchema = z.object({ action: z.string(), admin_id: z.string(), at: z.string().datetime(), fixture_id: z.string().optional() });
export const RunSchema = z.object({
  id: z.string().uuid(), created_by: z.string(), created_at: z.string().datetime(),
  mode: ModeSchema, config_hash: z.string(), fixture_set_hash: z.string(), engine_version: z.string(),
  fixture_ids: z.array(z.string()).min(1).max(40), results: z.array(ResultSchema).max(40),
  fixture_snapshots: z.array(FixtureSchema).min(1).max(40),
  active: z.object({ fixture_id: z.string(), claim: z.string().uuid(), at: z.string().datetime() }).nullable(),
  history: z.array(HistorySchema).max(100),
  is_synthetic: z.literal(true),
});
export const ProposalStatusSchema = z.enum(["open", "reviewed", "accepted", "rejected", "verified"]);
export const DrillProposalSourceSchema = z.object({ drill_run_id: z.string().uuid(), drill_scenario_id: z.string().uuid(),
  classification: ClassificationSchema, ai_status: z.string(), evidence: z.array(z.string()).max(32) }).strict();
export const ProposalSchema = z.object({
  id: z.string().uuid(), run_id: z.string().uuid(), fixture_id: z.string(), created_at: z.string().datetime(),
  status: ProposalStatusSchema, impact: z.enum(["low", "medium", "high"]),
  kind: z.enum(["rule_review", "weight_review", "explanation", "false_positive", "regression_fixture", "safety_guidance", "ai_review"]),
  hypothesis: z.string().trim().min(10).max(1000), recommendation: z.string().trim().min(10).max(1000),
  evidence: ResultSchema, retest_id: z.string().uuid().nullable(), history: z.array(HistorySchema).max(30),
  review_note: z.string().max(1000).nullable(),
  drill_source: DrillProposalSourceSchema.optional(),
  is_synthetic: z.literal(true),
});
export const LabSnapshotSchema = z.object({ runs: z.array(RunSchema), proposals: z.array(ProposalSchema) });
export type DefenseResult = z.infer<typeof ResultSchema>;
export type DefenseRun = z.infer<typeof RunSchema>;
export type DefenseProposal = z.infer<typeof ProposalSchema>;
export type LabSnapshot = z.infer<typeof LabSnapshotSchema>;
