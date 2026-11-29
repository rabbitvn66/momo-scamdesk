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
  // Gemini không biết id tệp; server gán sau khi lưu bằng chứng.
  file_id: z.string().uuid().optional(),
  excerpt: z.string().trim().min(1).describe("Đoạn trích dẫn chứng minh nguyên văn từ tài liệu hoặc lời khai"),
}).strict();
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
 * Bất biến liên trường được kiểm tra riêng bằng validateProfileInvariants sau khi parse.
 */
export function createFieldSchema<T extends z.ZodTypeAny>(valueSchema: T) {
  return z.object({
      value: valueSchema.nullable(),
      provenance: ProvenanceSchema,
      level: LevelSchema,
      evidence: z.array(EvidenceSchema).default([]),
    }).strict();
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
}).strict();

export type TacticProfile = z.infer<typeof TacticProfileSchema>;

/** Bất biến kiểm tra sau khi parse; không đưa refine vào JSON Schema gửi Gemini. */
export function validateProfileInvariants(profile: TacticProfile): string[] {
  const issues: string[] = [];
  const fields = ["attack_vector", "impersonated_role", "impersonated_organization", "requested_action", "requested_tool", "payment_channel", "scenario_steps", "url_pattern", "distinctive_markers"] as const;
  for (const name of fields) {
    const field = profile[name];
    const value = field.value;
    if (value === null) {
      if (field.level !== "low") issues.push(`${name}: giá trị null phải có level low`);
      if (field.evidence.length !== 0) issues.push(`${name}: giá trị null không được có evidence`);
    } else {
      if (Array.isArray(value) && value.length === 0) issues.push(`${name}: mảng rỗng phải dùng null`);
      if (field.provenance === "in_material" && field.evidence.length === 0) {
        issues.push(`${name}: in_material cần evidence`);
      }
    }
    if (field.provenance === "inferred" && field.level === "high") {
      issues.push(`${name}: inferred không được có level high`);
    }
  }
  return issues;
}
