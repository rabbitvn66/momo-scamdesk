import { z } from "zod";
import { TacticProfileSchema, TACTIC_PROFILE_SCHEMA_VERSION } from "./tactic-profile";

/**
 * @file extraction.ts
 * @description Zod schema cho dữ liệu đầu ra từ bước trích xuất AI từ văn bản hoặc ảnh.
 */

export const EXTRACTION_SCHEMA_VERSION = TACTIC_PROFILE_SCHEMA_VERSION;

export const ExtractedEntitySchema = z.object({
  type: z.enum(["account", "phone", "url", "domain"]),
  value_raw: z.string(),
  value_normalized: z.string(),
  bank: z.string().nullable().optional(),
  confidence_level: z.enum(["high", "medium", "low"]),
  needs_confirmation: z.boolean().optional().default(false),
});

export const CaseExtractionResultSchema = z.object({
  summary: z.string().trim().min(1).max(300).describe("Tóm tắt ngắn gọn thủ đoạn lừa đảo trong 1-2 câu"),
  amount_vnd: z.number().int().nonnegative().nullable().describe("Số tiền bị chiếm đoạt nếu có bằng chứng"),
  transaction_time: z.string().datetime({ offset: true }).nullable().describe("Thời điểm diễn ra nếu có"),
  entities: z.array(ExtractedEntitySchema).default([]),
  tactic_profile: TacticProfileSchema,
}).strict();

export type CaseExtractionResult = z.infer<typeof CaseExtractionResultSchema>;
