import { z } from "zod";
import { PrecheckInputSchema } from "@/lib/precheck/types";
import { SECURITY_EVENT_CODES } from "@/lib/security/config";
import { TacticProfileSchema } from "@/lib/ai/schemas/tactic-profile";
import { CaseExtractionResultSchema } from "@/lib/ai/schemas/extraction";

export const TruthSchema = z.enum(["positive", "negative", "inconclusive"]);
export type Truth = z.infer<typeof TruthSchema>;
export const MixedInputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("transfer_precheck"), input: PrecheckInputSchema,
    intelligence: z.object({ recipient_confirmed: z.boolean(), domain_confirmed: z.boolean(), available: z.boolean() }).strict() }).strict(),
  z.object({ kind: z.literal("security_event"), code: z.enum(SECURITY_EVENT_CODES),
    event_count: z.number().int().min(0).max(50), distinct_targets: z.number().int().min(0).max(50) }).strict(),
  z.object({ kind: z.literal("scam_report"), is_synthetic: z.literal(true), raw_text: z.string().min(30).max(1500),
    reference_profile: TacticProfileSchema }).strict(),
]).superRefine((value, ctx) => {
  if (value.kind === "security_event" && value.distinct_targets > value.event_count) ctx.addIssue({ code: "custom", message: "Số đối tượng không hợp lệ." });
  if (value.kind === "transfer_precheck" && !value.input.recipient.startsWith("DEMO-")) ctx.addIssue({ code: "custom", message: "Chỉ định danh giả lập." });
  if (value.kind === "transfer_precheck" && value.input.link) {
    try { if (!new URL(value.input.link).hostname.endsWith(".example")) throw new Error(); }
    catch { ctx.addIssue({ code: "custom", message: "Chỉ tên miền .example." }); }
  }
  if (value.kind === "scam_report" && (!value.raw_text.includes("DEMO") || /https?:\/\/(?![^\s/]*\.example\b)/i.test(value.raw_text)))
    ctx.addIssue({ code: "custom", message: "Báo cáo phải dùng dữ liệu giả lập an toàn." });
});
export type MixedInput = z.infer<typeof MixedInputSchema>;
export const ReviewSchema = z.object({ analyst_id: z.string(), claimed_at: z.string().datetime(),
  completed_at: z.string().datetime().optional(), decision: z.enum(["needs_review", "cleared"]).optional() }).strict();
export const DrillAiStepStatusSchema = z.enum(["not_requested", "success", "cached", "fallback", "quota", "timeout", "invalid_output", "provider_error"]);
export const ReportCheckpointSchema = z.object({
  extraction: z.object({ result: CaseExtractionResultSchema,
    status: DrillAiStepStatusSchema }).strict(),
}).strict();
export type ReportCheckpoint = z.infer<typeof ReportCheckpointSchema>;
export const DetectionSchema = z.object({ execution: z.literal("done"), detected: z.boolean(),
  severity: z.enum(["low", "medium", "high"]), summary: z.string().max(600),
  evidence: z.array(z.string().max(600)).max(32), ai_status: z.enum(["not_requested", "success", "cached", "fallback", "timeout"]),
  ai_reason: z.string().nullable(), engine: z.enum(["precheck", "security_rules", "case_extraction"]), duration_ms: z.number().nonnegative(),
  evaluation_status: z.enum(["evaluated", "inconclusive"]).optional(),
  ai_steps: z.object({ extraction: DrillAiStepStatusSchema, comparison: DrillAiStepStatusSchema }).strict().optional(),
  tactic_similarity: z.enum(["suspected", "insufficient_evidence", "different"]).optional(),
  counter_evidence: z.array(z.string()).max(32).optional(),
  queued_at: z.string().datetime().optional(), review: ReviewSchema.optional() }).strict();
export type Detection = z.infer<typeof DetectionSchema>;
export const ExecutionClaimSchema = z.object({ execution: z.literal("running"), claim_id: z.string().uuid(), started_at: z.string().datetime(),
  checkpoint: ReportCheckpointSchema.optional() }).strict();
export const WorkQueueSchema = z.enum(["investigation", "security", "helpdesk"]);
export type WorkQueue = z.infer<typeof WorkQueueSchema>;
export const WorkItemSchema = z.object({ id: z.string().uuid(), summary: z.string(), evidence: z.array(z.string()),
  status: z.enum(["queued", "in_progress"]), can_resolve: z.boolean(), assignment_id: z.string().uuid().nullable(),
  priority: z.enum(["low", "medium", "high"]).nullable(), assignee: z.string().nullable(),
  synthetic_label: z.literal("Dữ liệu giả lập").optional() }).strict();
export type WorkItem = z.infer<typeof WorkItemSchema>;
export const WorkItemsSchema = z.object({ items: z.array(WorkItemSchema) }).strict();
