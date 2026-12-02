import { z } from "zod";
import { ActionPackageContentSchema, type ActionPackageStatus } from "../ai/schemas/package";

export const MAX_PACKAGES_PER_RECIPIENT = 3;
export function canCreatePackage(status: string): boolean {
  return status === "ready" || status === "in_progress" || status === "closed";
}
export function nextPackageStatus(status: ActionPackageStatus): "reviewed" | "exported" | null {
  return status === "draft" ? "reviewed" : status === "reviewed" ? "exported" : null;
}
const lines = z.array(z.string().trim().min(1).max(1500)).max(20);
export const DraftEditSchema = z.object({
  title: z.string().trim().min(1).max(240),
  executive_summary: z.string().trim().min(1).max(4000),
  facts_established: lines,
  evidence_summary: lines,
  recommended_actions: lines,
  missing_fields: lines,
}).strict();
export type DraftEdit = z.infer<typeof DraftEditSchema>;
export const StoredPackageContentSchema = ActionPackageContentSchema.extend({
  generation_mode: z.enum(["ai", "fallback", "template"]).optional(),
  edited_by_analyst: z.boolean().optional(),
  case_outcome_at_draft: z.enum(["confirmed_scam", "not_scam", "unknown"]).nullable().optional(),
  case_outcome_at_review: z.enum(["confirmed_scam", "not_scam", "unknown"]).nullable().optional(),
});
export type StoredPackageContent = z.infer<typeof StoredPackageContentSchema>;
const revision = z.string().regex(/^[a-f0-9]{64}$/);
export const PackageMutationSchema = z.union([
  z.object({ action: z.literal("edit"), revision, content: DraftEditSchema }).strict(),
  z.object({ status: z.enum(["reviewed", "exported"]), revision }).strict(),
]);
export type PackageMutation = z.infer<typeof PackageMutationSchema>;
