import { z } from "zod";
import { SLUG_REGEX } from "./vocab";

/**
 * @file tactic-profile.ts
 * @description Schema Zod cho Tactic Profile - Nguồn sự thật cho hồ sơ thủ đoạn ca lừa đảo.
 * Được định nghĩa và chuẩn hóa theo docs/06_ai_design.md mục 3 và Task T5.
 */

export const TACTIC_PROFILE_SCHEMA_VERSION = "tactic-profile.v1";

export const EvidenceSourceSchema = z.enum(["text", "file"]);
export type EvidenceSource = z.infer<typeof EvidenceSourceSchema>;

export const EvidenceSchema = z.object({
  source: EvidenceSourceSchema,
  file_id: z.string().uuid().optional(),
  excerpt: z.string().describe("Đoạn trích dẫn chứng minh nguyên văn từ tài liệu hoặc lời khai"),
});
export type Evidence = z.infer<typeof EvidenceSchema>;

export const ProvenanceSchema = z.enum(["in_material", "reporter_statement", "inferred"]);
export type Provenance = z.infer<typeof ProvenanceSchema>;

export const LevelSchema = z.enum(["high", "medium", "low"]);
export type Level = z.infer<typeof LevelSchema>;

/**
 * Định dạng Slug chuẩn cho các trường phân loại thủ đoạn: ^[a-z0-9_]+$
 */
export const SlugSchema = z
  .string()
  .regex(SLUG_REGEX, "Slug phải chỉ bao gồm ký tự thường a-z, chữ số 0-9 và dấu gạch dưới _ (^[a-z0-9_]+$)");

/**
 * Helper tạo Field schema có cấu trúc { value, provenance, level, evidence }.
 * Ràng buộc toàn vẹn dữ liệu:
 * - Nếu value === null, level KHÔNG được phép là "high" (vì không có bằng chứng trực tiếp thì không thể là high confidence).
 */
export function createFieldSchema<T extends z.ZodTypeAny>(valueSchema: T) {
  return z
    .object({
      value: valueSchema.nullable(),
      provenance: ProvenanceSchema,
      level: LevelSchema,
      evidence: z.array(EvidenceSchema).default([]),
    })
    .refine(
      (data) => {
        // Nếu value là null thì level không thể là high
        if (data.value === null && data.level === "high") {
          return false;
        }
        return true;
      },
      {
        message: "Không được phép đặt level là 'high' khi trường value là null",
        path: ["level"],
      }
    );
}

export const AttackVectorEnum = z.enum([
  "call",
  "sms",
  "social_chat",
  "email",
  "web",
  "in_person",
  "other",
]);

export const ScenarioFamilyEnum = z.enum([
  "police_impersonation",
  "investment_or_job",
  "fake_receipt",
  "other",
]);

export const TacticProfileSchema = z.object({
  attack_vector: createFieldSchema(AttackVectorEnum),
  impersonated_role: createFieldSchema(SlugSchema),
  impersonated_organization: createFieldSchema(z.string()),
  requested_action: createFieldSchema(SlugSchema),
  requested_tool: createFieldSchema(SlugSchema),
  payment_channel: createFieldSchema(SlugSchema),
  scenario_steps: createFieldSchema(z.array(z.string())),
  url_pattern: createFieldSchema(z.string()),
  distinctive_markers: createFieldSchema(z.array(z.string())),
  scenario_family: ScenarioFamilyEnum,
});

export type TacticProfile = z.infer<typeof TacticProfileSchema>;
