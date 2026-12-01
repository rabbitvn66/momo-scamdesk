import crypto from "node:crypto";
import { TacticProfileSchema, TacticProfile } from "../ai/schemas/tactic-profile";
import { maskIdentifier, normalizeEntityValue } from "../matching/normalize";
import type { CaseOutcome, CaseStatus } from "../db/schema";

/**
 * @file loader.ts
 * @description Logic thuần nạp và kiểm định dữ liệu seed synthetic (W2, T4, T4b).
 * 
 * Quy tắc bất biến:
 * 1. 100% dữ liệu synthetic:
 *    - Toàn bộ định danh (account, phone) BẮT BUỘC bắt đầu bằng tiền tố "DEMO".
 *    - Toàn bộ tên miền hoặc URL BẮT BUỘC có đuôi hoặc domain là ".example".
 * 2. TacticProfile phải parse hợp lệ qua TacticProfileSchema (Zod).
 * 3. Deterministic ID: Sinh UUID v5 hoặc SHA-256 derived UUID từ case_id + entity / evidence field
 *    để đảm bảo tính idempotent tuyệt đối khi insert lại (onConflictDoNothing).
 */

export interface RawSeedEntity {
  type: "account" | "phone" | "url" | "domain";
  value_normalized: string;
  value_masked?: string;
  bank?: string | null;
  needs_confirmation?: boolean;
  confirmed_by?: "reporter" | "analyst" | null;
  lookup_eligible?: boolean;
}

export interface RawSeedCase {
  id: string;
  source?: "seed";
  is_synthetic?: boolean;
  status?: CaseStatus;
  outcome?: CaseOutcome | null;
  created_at?: string;
  closed_at?: string | null;
  urgency_score?: number;
  scenario_family: "police_impersonation" | "investment_or_job" | "fake_receipt" | "other";
  raw_text: string;
  summary: string;
  amount_vnd?: number | null;
  transaction_time?: string | null;
  tactic_profile: unknown;
  entities: RawSeedEntity[];
  // optional fields for provenance
  prompt_version?: string;
  model_name?: string;
}


export interface TransformedSeedCase {
  caseRecord: {
    id: string;
    source: "seed";
    is_synthetic: true;
    status: CaseStatus;
    outcome: CaseOutcome | null;
    created_at?: Date;
    closed_at: Date | null;
    raw_text: string;
    summary: string;
    scenario_family: string;
    amount_vnd: number | null;
    transaction_time: Date | null;
    tactic_profile: TacticProfile;
    urgency_score: number;
    prompt_version: string;
    model_name: string;
  };
  entities: Array<{
    id: string;
    case_id: string;
    type: "account" | "phone" | "url" | "domain";
    value_normalized: string;
    value_masked: string;
    bank: string | null;
    needs_confirmation: boolean;
    confirmed_by: "analyst";
    lookup_eligible: boolean;
  }>;
  evidenceRefs: Array<{
    id: string;
    case_id: string;
    field_path: string;
    source: "text" | "file";
    excerpt: string;
    provenance: "in_material" | "reporter_statement" | "inferred";
    level: "high" | "medium" | "low";
    verified_verbatim: boolean;
  }>;
}

/**
 * Sinh UUID xác định (deterministic UUID v5-like) từ seed chuỗi
 * Giúp các bảng con (entities, evidence_refs) có ID cố định khi seed lặp lại.
 */
export function generateDeterministicUuid(namespace: string, key: string): string {
  const hash = crypto.createHash("sha256").update(`${namespace}:${key}`).digest("hex");
  // Định dạng thành UUID: 8-4-4-4-12
  return [
    hash.substring(0, 8),
    hash.substring(8, 12),
    "4" + hash.substring(13, 16), // version 4
    "8" + hash.substring(17, 20), // variant
    hash.substring(20, 32),
  ].join("-");
}

/**
 * Kiểm tra xem một định danh hoặc domain có tuân thủ quy tắc 100% synthetic hay không.
 * - account / phone: Bắt buộc bắt đầu bằng "DEMO"
 * - domain / url: Bắt buộc kết thúc bằng hoặc chứa ".example"
 */
export function isSyntheticIdentifier(type: "account" | "phone" | "url" | "domain", value: string): boolean {
  if (!value || typeof value !== "string") return false;
  const val = value.trim();

  if (type === "account" || type === "phone") {
    return val.toUpperCase().startsWith("DEMO");
  }

  if (type === "domain" || type === "url") {
    const lower = val.toLowerCase();
    return lower.endsWith(".example") || lower.includes(".example/") || lower.includes(".example?");
  }

  return false;
}

/**
 * Thẩm tra toàn bộ một ca seed trước khi insert vào database.
 * Ném lỗi nếu có bất kỳ vi phạm nào.
 */
export function validateSeedCase(rawCase: RawSeedCase): {
  validProfile: TacticProfile;
} {
  // 1. Validate Tactic Profile
  const parsedProfile = TacticProfileSchema.safeParse(rawCase.tactic_profile);
  if (!parsedProfile.success) {
    throw new Error(`Ca seed ${rawCase.id} có tactic_profile không hợp lệ: ${parsedProfile.error.message}`);
  }

  // 2. Kiểm tra quy tắc synthetic cho mọi entity
  for (const entity of rawCase.entities || []) {
    const isSynthetic = isSyntheticIdentifier(entity.type, entity.value_normalized);
    if (!isSynthetic) {
      throw new Error(
        `Từ chối bản ghi seed ${rawCase.id}: Định danh "${entity.value_normalized}" (loại ${entity.type}) vi phạm quy tắc synthetic! Bắt buộc phải có tiền tố DEMO hoặc domain .example`
      );
    }
    const normalized = normalizeEntityValue(entity.type, entity.value_normalized);
    if (!normalized.isValid || normalized.normalized !== entity.value_normalized) {
      throw new Error(`Ca seed ${rawCase.id} có value_normalized không chuẩn: ${entity.value_normalized}`);
    }
  }

  if (rawCase.outcome && rawCase.status !== "closed") {
    throw new Error(`Ca seed ${rawCase.id} có outcome nhưng chưa đóng`);
  }
  if (rawCase.created_at && Number.isNaN(Date.parse(rawCase.created_at))) {
    throw new Error(`Ca seed ${rawCase.id} có created_at không hợp lệ`);
  }
  if (rawCase.closed_at && (rawCase.status !== "closed" || Number.isNaN(Date.parse(rawCase.closed_at)))) {
    throw new Error(`Ca seed ${rawCase.id} có closed_at không hợp lệ`);
  }

  // 3. Kiểm tra các định danh xuất hiện trong distinctive_markers hoặc url_pattern của profile nếu có
  const profile = parsedProfile.data;
  if (profile.url_pattern.value) {
    if (!profile.url_pattern.value.includes(".example")) {
      throw new Error(`Ca seed ${rawCase.id} có url_pattern "${profile.url_pattern.value}" không thuộc tên miền .example!`);
    }
  }

  return { validProfile: profile };
}

/**
 * Chuyển đổi dữ liệu ca seed sang cấu trúc các bảng DB với deterministic ID.
 */
export function transformSeedCase(rawCase: RawSeedCase): TransformedSeedCase {
  const { validProfile } = validateSeedCase(rawCase);

  const caseRecord: TransformedSeedCase["caseRecord"] = {
    id: rawCase.id,
    source: "seed",
    is_synthetic: true,
    status: rawCase.status ?? "ready",
    outcome: rawCase.outcome ?? null,
    ...(rawCase.created_at ? { created_at: new Date(rawCase.created_at) } : {}),
    closed_at: rawCase.closed_at ? new Date(rawCase.closed_at) : null,
    raw_text: rawCase.raw_text,
    summary: rawCase.summary,
    scenario_family: rawCase.scenario_family,
    amount_vnd: rawCase.amount_vnd ?? null,
    transaction_time: rawCase.transaction_time ? new Date(rawCase.transaction_time) : null,
    tactic_profile: validProfile,
    urgency_score: rawCase.urgency_score ?? (rawCase.amount_vnd && rawCase.amount_vnd > 20000000 ? 8.5 : 5.0),
    prompt_version: rawCase.prompt_version ?? "unknown",
    model_name: rawCase.model_name ?? "unknown",
  };

  const entities: TransformedSeedCase["entities"] = (rawCase.entities || []).map((entity) => ({
    id: generateDeterministicUuid(rawCase.id, `entity:${entity.type}:${entity.value_normalized}`),
    case_id: rawCase.id,
    type: entity.type,
    value_normalized: entity.value_normalized,
    value_masked: entity.value_masked || maskIdentifier(entity.value_normalized),
    bank: entity.bank || null,
    needs_confirmation: entity.needs_confirmation ?? false,
    confirmed_by: "analyst",
    // Ca seed synthetic, xác nhận sẵn phục vụ demo; không đi qua quy tắc D21
    lookup_eligible: entity.lookup_eligible ?? true,
  }));

  const evidenceRefs: TransformedSeedCase["evidenceRefs"] = [];
  const fieldKeys: Array<keyof Omit<TacticProfile, "scenario_family">> = [
    "attack_vector",
    "impersonated_role",
    "impersonated_organization",
    "requested_action",
    "requested_tool",
    "payment_channel",
    "scenario_steps",
    "url_pattern",
    "distinctive_markers",
  ];

  for (const fieldKey of fieldKeys) {
    const field = validProfile[fieldKey];
    if (field && Array.isArray(field.evidence)) {
      field.evidence.forEach((ev, idx) => {
        evidenceRefs.push({
          id: generateDeterministicUuid(rawCase.id, `evidence:${fieldKey}:${idx}:${ev.excerpt}`),
          case_id: rawCase.id,
          field_path: `tactic_profile.${fieldKey}`,
          source: ev.source,
          excerpt: ev.excerpt,
          provenance: field.provenance,
          level: field.level,
          verified_verbatim:
            typeof rawCase.raw_text === "string" && rawCase.raw_text.includes(ev.excerpt),
        });
      });
    }
  }

  return {
    caseRecord,
    entities,
    evidenceRefs,
  };
}
