import { z } from "zod";

/**
 * @file tactic-profile.ts
 * @description Schema Zod cho Tactic Profile - Nguồn sự thật cho hồ sơ thủ đoạn ca lừa đảo.
 * Được định nghĩa theo docs/06_ai_design.md mục 3.
 */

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

export function createFieldSchema<T extends z.ZodTypeAny>(valueSchema: T) {
  return z.object({
    value: valueSchema.nullable(),
    provenance: ProvenanceSchema,
    level: LevelSchema,
    evidence: z.array(EvidenceSchema).default([]),
  });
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
  impersonated_role: createFieldSchema(z.string()),
  impersonated_organization: createFieldSchema(z.string()),
  requested_action: createFieldSchema(z.string()),
  requested_tool: createFieldSchema(z.string()),
  payment_channel: createFieldSchema(z.string()),
  scenario_steps: createFieldSchema(z.array(z.string())),
  url_pattern: createFieldSchema(z.string()),
  distinctive_markers: createFieldSchema(z.array(z.string())),
  scenario_family: ScenarioFamilyEnum,
});

export type TacticProfile = z.infer<typeof TacticProfileSchema>;
