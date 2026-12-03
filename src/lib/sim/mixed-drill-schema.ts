import { z } from "zod";
import { PrecheckInputSchema } from "@/lib/precheck/types";
import { SECURITY_EVENT_CODES } from "@/lib/security/config";

export const TruthSchema = z.enum(["positive", "negative", "inconclusive"]);
export type Truth = z.infer<typeof TruthSchema>;
export const MixedInputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("transfer_precheck"), input: PrecheckInputSchema,
    intelligence: z.object({ recipient_confirmed: z.boolean(), domain_confirmed: z.boolean(), available: z.boolean() }).strict() }).strict(),
  z.object({ kind: z.literal("security_event"), code: z.enum(SECURITY_EVENT_CODES),
    event_count: z.number().int().min(0).max(50), distinct_targets: z.number().int().min(0).max(50) }).strict(),
]).superRefine((value, ctx) => {
  if (value.kind === "security_event" && value.distinct_targets > value.event_count) ctx.addIssue({ code: "custom", message: "Số đối tượng không hợp lệ." });
  if (value.kind === "transfer_precheck" && !value.input.recipient.startsWith("DEMO-")) ctx.addIssue({ code: "custom", message: "Chỉ định danh giả lập." });
  if (value.kind === "transfer_precheck" && value.input.link) {
    try { if (!new URL(value.input.link).hostname.endsWith(".example")) throw new Error(); }
    catch { ctx.addIssue({ code: "custom", message: "Chỉ tên miền .example." }); }
  }
});
export type MixedInput = z.infer<typeof MixedInputSchema>;
export const ReviewSchema = z.object({ analyst_id: z.string(), claimed_at: z.string().datetime(),
  completed_at: z.string().datetime().optional(), decision: z.enum(["needs_review", "cleared"]).optional() }).strict();
export const DetectionSchema = z.object({ execution: z.literal("done"), detected: z.boolean(),
  severity: z.enum(["low", "medium", "high"]), summary: z.string().max(600),
  evidence: z.array(z.string().max(600)).max(32), ai_status: z.enum(["not_requested", "success", "cached", "fallback", "timeout"]),
  ai_reason: z.string().nullable(), engine: z.enum(["precheck", "security_rules"]), duration_ms: z.number().nonnegative(),
  review: ReviewSchema.optional() }).strict();
export type Detection = z.infer<typeof DetectionSchema>;
export const ExecutionClaimSchema = z.object({ execution: z.literal("running"), claim_id: z.string().uuid(), started_at: z.string().datetime() }).strict();
export const WorkQueueSchema = z.enum(["investigation", "security", "helpdesk"]);
export type WorkQueue = z.infer<typeof WorkQueueSchema>;
export const WorkItemSchema = z.object({ id: z.string().uuid(), summary: z.string(), evidence: z.array(z.string()),
  status: z.enum(["queued", "in_progress"]), can_resolve: z.boolean(), assignment_id: z.string().uuid().nullable() }).strict();
export type WorkItem = z.infer<typeof WorkItemSchema>;
export const WorkItemsSchema = z.object({ items: z.array(WorkItemSchema) }).strict();
