import { z } from "zod";
import { normalizeEntityValue } from "@/lib/matching/normalize";
import { analyzeUrl } from "@/lib/precheck/url-check";

export const LOOKUP_NOTICE =
  "Không có kết quả ≠ an toàn. Đây chỉ là tra cứu chính xác trong danh sách chỉ báo đã xác nhận; kết quả không thay thế đánh giá của chuyên viên.";
export const LookupTypeSchema = z.enum(["account", "phone", "domain", "url"]);
export const LookupInputSchema = z
  .object({
    identifier: z.string().trim().min(1).max(512),
    type: LookupTypeSchema.optional(),
  })
  .strict();
export type LookupInput = z.infer<typeof LookupInputSchema>;
export type LookupCandidate = { type: z.infer<typeof LookupTypeSchema>; normalized: string };

export function lookupHost(input: LookupInput) {
  const looksLikeHost = /^https?:\/\//i.test(input.identifier) || /\.[a-z]{2,}(?:[/:?#]|$)/i.test(input.identifier);
  return input.type === "domain" || input.type === "url" || looksLikeHost
    ? analyzeUrl(input.identifier, { assumeHostIfNoScheme: true }) : null;
}

export function lookupCandidates(input: LookupInput): LookupCandidate[] {
  return (input.type ? [input.type] : LookupTypeSchema.options)
    .map((type) => normalizeEntityValue(type, input.identifier))
    .filter((result) => result.isValid)
    .map((result) => ({ type: result.type, normalized: result.normalized }));
}

export const LookupResponseSchema = z.object({
  result: z.enum(["known_confirmed_indicator", "no_confirmed_match", "temporarily_unavailable"]),
  notice: z.string(),
  is_synthetic: z.literal(true),
  defanged_host: z.string().optional(),
  error: z.object({ code: z.string(), message: z.string() }).optional(),
});
export type LookupResponse = z.infer<typeof LookupResponseSchema>;
