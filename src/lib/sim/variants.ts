import { TacticProfileSchema, type TacticProfile } from "../ai/schemas/tactic-profile";
import { generateDeterministicUuid, isSyntheticIdentifier } from "../seed/loader";
import { FAKE_RECEIPT_SCENARIO } from "./scenarios/fake-receipt";
import { INVESTMENT_OR_JOB_SCENARIO } from "./scenarios/investment-or-job";
import { POLICE_IMPERSONATION_SCENARIO } from "./scenarios/police-impersonation";

export const GENERATOR_VERSION = "sim-variants.v2";
export const SCENARIOS = [POLICE_IMPERSONATION_SCENARIO, INVESTMENT_OR_JOB_SCENARIO, FAKE_RECEIPT_SCENARIO] as const;
export type ScenarioId = (typeof SCENARIOS)[number]["id"];
export type VariantType = "base" | "hard_positive" | "hard_negative" | "easy_negative";

export interface SimVariant {
  id: string;
  case_id: string;
  campaign_id: string;
  variant_type: VariantType;
  generator_version: string;
  seed: number;
  is_synthetic: true;
  scenario_family: TacticProfile["scenario_family"];
  raw_text: string;
  tactic_profile: TacticProfile;
  entities: Array<{ type: "account" | "domain"; value_normalized: string }>;
}

const profileSettings = {
  police_impersonation: { role: "police_officer", action: "transfer_money", vector: "call", channel: "bank_transfer" },
  investment_or_job: { role: "recruiter", action: "transfer_money", vector: "social_chat", channel: "bank_transfer" },
  fake_receipt: { role: "buyer", action: "release_goods", vector: "social_chat", channel: "bank_transfer" },
} as const;

const paraphrasedSteps = {
  police_impersonation: ["Người gọi viện cớ hồ sơ điều tra liên quan dòng tiền", "Đưa đường dẫn xem giấy triệu tập dựng", "Đòi chuyển khoản vào tài khoản tạm giữ"],
  investment_or_job: ["Mời làm nhiệm vụ tại nhà để nhận hoa hồng", "Trả thưởng cho đơn nhỏ ban đầu", "Đòi nạp tiền mở cấp nhiệm vụ cao rồi khóa rút"],
  fake_receipt: ["Đưa ra biên nhận chuyển khoản dựng", "Thúc giục bàn giao hàng hoặc hoàn lại tiền"],
} as const;

function field<T>(value: T) {
  return { value, provenance: "in_material" as const, level: "high" as const, evidence: [] };
}

/** Deterministic synthetic variants; labels reflect lineage, never model output. */
export function generateVariantsFromScenario(scenarioId: ScenarioId, count = 3): SimVariant[] {
  const scenario = SCENARIOS.find((item) => item.id === scenarioId);
  if (!scenario) throw new Error(`Unknown scenario: ${scenarioId}`);
  if (!Number.isInteger(count) || count < 1 || count > 20) throw new Error("count must be 1..20");
  const family = scenario.scenario_family;
  const familyCode = family === "police_impersonation" ? "POL" : family === "investment_or_job" ? "JOB" : "REC";
  const variants: SimVariant[] = [];
  for (const variant_type of ["base", "hard_positive", "hard_negative", "easy_negative"] as const) {
    for (let seed = 0; seed < (variant_type === "base" ? 1 : count); seed++) {
      const differentFamily = SCENARIOS[(SCENARIOS.indexOf(scenario) + 1) % SCENARIOS.length];
      const source = variant_type === "easy_negative" ? differentFamily : scenario;
      const sourceFamily = source.scenario_family as keyof typeof profileSettings;
      const sourceSettings = profileSettings[sourceFamily];
      const code = sourceFamily === "police_impersonation" ? "POL" : sourceFamily === "investment_or_job" ? "JOB" : "REC";
      const alternate = variant_type === "hard_negative";
      const campaign_id = alternate ? `${scenario.id}_alternate` : source.id;
      const suffix = `${familyCode}-${variant_type.toUpperCase()}-${seed}`;
      const account = `DEMO-ACC-${suffix}`;
      const domain = `demo-${suffix.toLowerCase()}.example`;
      const organization = alternate ? `DEMO-${code}-OTHER` : `DEMO-${code}-ORG`;
      const steps = alternate
        ? ["Thông báo một chương trình khác", "Yêu cầu xác nhận hồ sơ bằng quy trình khác"]
        : variant_type === "hard_positive"
          ? paraphrasedSteps[sourceFamily].map((step, index) => `${step} (mẫu ${seed + 1}, bước ${index + 1})`)
          : source.definition.steps.map((step, index) => `${step} (mẫu ${seed + 1}, bước ${index + 1})`);
      const markers = alternate ? [`DEMO-MARK-OTHER-${suffix}`] : [`DEMO-MARK-${code}`, `DEMO-MARK-${suffix}`];
      const tactic_profile = TacticProfileSchema.parse({
        attack_vector: field(variant_type === "hard_positive" && seed % 2 === 0 ? "sms" : sourceSettings.vector),
        impersonated_role: field(sourceSettings.role),
        impersonated_organization: field(organization),
        requested_action: field(alternate ? "verify_identity" : sourceSettings.action),
        requested_tool: { value: null, provenance: "in_material", level: "low", evidence: [] },
        payment_channel: field(sourceSettings.channel),
        scenario_steps: field(steps),
        url_pattern: field(domain),
        distinctive_markers: field(markers),
        scenario_family: sourceFamily,
      });
      const entities: SimVariant["entities"] = [
        { type: "account", value_normalized: account },
        { type: "domain", value_normalized: domain },
      ];
      if (!entities.every((entity) => isSyntheticIdentifier(entity.type, entity.value_normalized))) {
        throw new Error("Non-synthetic identifier generated");
      }
      variants.push({
        id: generateDeterministicUuid(GENERATOR_VERSION, `${scenarioId}:${variant_type}:${seed}:variant`),
        case_id: generateDeterministicUuid(GENERATOR_VERSION, `${scenarioId}:${variant_type}:${seed}:case`),
        campaign_id,
        variant_type,
        generator_version: GENERATOR_VERSION,
        seed,
        is_synthetic: true,
        scenario_family: sourceFamily,
        raw_text: `[DỮ LIỆU MÔ PHỎNG] ${organization}. ${steps.join(". ")}. Dấu hiệu: ${markers.join(", ")}. Tài khoản ${account}. Trang ${domain}.`,
        tactic_profile,
        entities,
      });
    }
  }
  return variants;
}
