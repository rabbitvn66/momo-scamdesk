import { z } from "zod";
import { PrecheckInputSchema } from "@/lib/precheck/types";
import { ScenarioFamilyEnum } from "@/lib/ai/schemas/tactic-profile";

export const FIXTURE_VERSION = "defense-fixtures.v1";
export const GROUP_LABELS = {
  authority: "Giả danh người có thẩm quyền", family: "Giả danh người thân",
  investment_job: "Việc làm và đầu tư", unusual_payment: "Thanh toán bất thường",
  suspicious_link: "Tin nhắn và liên kết", fake_receipt: "Chứng từ giao dịch giả",
  urgency: "Áp lực thời gian", sensitive_data: "Dữ liệu nhạy cảm",
  legitimate: "Tình huống hợp lệ", insufficient: "Thiếu dữ liệu",
} as const;
export const RiskSchema = z.enum(["low", "medium", "high"]);
export const FixtureSchema = z.object({
  id: z.string().regex(/^DEMO-LAB-\d{3}$/), title: z.string().min(1).max(150),
  group: z.enum(["authority", "family", "investment_job", "unusual_payment", "suspicious_link", "fake_receipt", "urgency", "sensitive_data", "legitimate", "insufficient"]),
  scenario_family: ScenarioFamilyEnum,
  purpose: z.string().min(10).max(500), input: PrecheckInputSchema.extend({ memo: z.string().max(300) }),
  intelligence: z.object({ recipient_confirmed: z.boolean(), domain_confirmed: z.boolean(), available: z.boolean() }).strict(),
  expected: z.object({
    truth: z.enum(["positive", "negative", "inconclusive"]),
    levels: z.array(RiskSchema).min(1).max(3), signals: z.array(z.string().regex(/^[a-z0-9_]+$/)).max(12),
    rationale: z.string().min(20).max(1000),
  }).strict(),
  version: z.literal(FIXTURE_VERSION), is_synthetic: z.literal(true), difficulty: z.enum(["easy", "medium", "hard"]),
}).strict().superRefine((fixture, context) => {
  if (!fixture.input.recipient.startsWith("DEMO-")) context.addIssue({ code: "custom", message: "Định danh phải synthetic." });
  if (fixture.input.link) {
    try {
      if (!new URL(fixture.input.link).hostname.endsWith(".example")) context.addIssue({ code: "custom", message: "Chỉ dùng domain .example." });
    } catch { context.addIssue({ code: "custom", message: "URL fixture không hợp lệ." }); }
  }
  if (fixture.expected.truth === "negative" && fixture.expected.levels.some(level => level !== "low"))
    context.addIssue({ code: "custom", message: "Ground truth negative chỉ chấp nhận low." });
  if (fixture.expected.truth === "positive" && fixture.expected.levels.includes("low"))
    context.addIssue({ code: "custom", message: "Ground truth positive không chấp nhận low." });
});
export const FixtureSetSchema = z.array(FixtureSchema).min(1).max(40).superRefine((fixtures, context) => {
  if (new Set(fixtures.map(fixture => fixture.id)).size !== fixtures.length)
    context.addIssue({ code: "custom", message: "Fixture ID bị trùng." });
});
export type DefenseFixture = z.infer<typeof FixtureSchema>;
