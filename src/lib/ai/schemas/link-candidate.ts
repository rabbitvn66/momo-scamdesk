import { z } from "zod";

/**
 * @file link-candidate.ts
 * @description Zod schema cho kết quả so sánh liên kết giữa hai ca.
 */

export const FieldMatchStatusSchema = z.enum(["match", "partial_match", "different", "unknown"]);
export type FieldMatchStatus = z.infer<typeof FieldMatchStatusSchema>;

export const FieldComparisonResultSchema = z.object({
  field: z.string(),
  status: FieldMatchStatusSchema,
  reason: z.string().describe("Lý do đánh giá bằng tiếng Việt"),
  evidence_a: z.string().nullable(),
  evidence_b: z.string().nullable(),
});
export type FieldComparisonResult = z.infer<typeof FieldComparisonResultSchema>;

export const LinkCandidateComparisonSchema = z.object({
  field_results: z.array(FieldComparisonResultSchema),
  counter_evidence: z.array(z.string()).describe("Các điểm mâu thuẫn chỉ ra có thể là 2 chiến dịch khác nhau"),
  summary_reason: z.string().describe("Giải thích ngắn gọn mối liên hệ chiến thuật"),
});

export type LinkCandidateComparison = z.infer<typeof LinkCandidateComparisonSchema>;
