import { ActionPackageRecipient } from "../ai/schemas/package";
import { TacticProfile } from "../ai/schemas/tactic-profile";

/**
 * @file input.ts
 * @description Chuẩn bị dữ liệu gửi LLM để sinh Owner Action Package (hàm thuần xác định).
 *
 * Nguyên tắc bảo mật & quyền riêng tư:
 * - Entities gửi LLM chỉ ở dạng masked (value_masked), KHÔNG gửi raw value hay value_normalized.
 * - Chỉ các liên kết có trạng thái confirmed_link mới được đưa vào ngữ cảnh liên kết chéo.
 *   (KHÔNG đưa suspected_link, rejected_link, removed_link).
 * - KHÔNG đưa toàn văn raw_text của người dùng vào prompt; ưu tiên summary, profile và excerpts.
 * - Danh sách redacted_fields do code tạo để đảm bảo tính xác định và ghi đè an toàn.
 */

export interface PackageInputEntity {
  type: string;
  value_masked: string;
  bank?: string | null;
}

export interface PackageInputLink {
  other_case_id: string;
  status: string;
  score: number;
}

export interface PackageInputEvidence {
  field_path: string;
  source: string;
  excerpt: string | null;
}

export interface CaseRowForPackage {
  id: string;
  summary: string | null;
  tactic_profile: unknown;
  scenario_family: string | null;
  amount_vnd: number | null;
  transaction_time: Date | null;
}

export interface BuiltPackageInput {
  case_id: string;
  recipient: ActionPackageRecipient;
  case_summary: string;
  tactic_profile: TacticProfile | null;
  scenario_family: string | null;
  amount_vnd: number | null;
  transaction_time: string | null;
  entities_masked: PackageInputEntity[];
  confirmed_links: PackageInputLink[];
  evidence_excerpts: string[];
  redacted_fields: string[];
}

export function buildPackageInput(params: {
  recipient: ActionPackageRecipient;
  caseRow: CaseRowForPackage;
  entities: Array<{ type: string; value_masked: string; bank?: string | null }>;
  evidence: Array<{ field_path: string; source: string; excerpt?: string | null }>;
  links: Array<{ status: string; case_a: string; case_b: string; score: number }>;
}): BuiltPackageInput {
  const { recipient, caseRow, entities, evidence, links } = params;

  // 1. Chỉ lọc các liên kết confirmed_link
  const confirmedLinks: PackageInputLink[] = links
    .filter((l) => l.status === "confirmed_link")
    .map((l) => {
      const otherCaseId = l.case_a === caseRow.id ? l.case_b : l.case_a;
      return {
        other_case_id: otherCaseId,
        status: l.status,
        score: l.score,
      };
    });

  // 2. Format entities ở dạng masked
  const entitiesMasked: PackageInputEntity[] = entities.map((e) => ({
    type: e.type,
    value_masked: e.value_masked,
    bank: e.bank ?? null,
  }));

  // 3. Lấy excerpts từ evidence (không lấy raw_text)
  const evidenceExcerpts = evidence
    .map((ev) => ev.excerpt)
    .filter((exc): exc is string => typeof exc === "string" && exc.trim().length > 0);

  // 4. Danh sách các trường bị che do code xác định
  const redactedFields: string[] = [];
  const hasAccounts = entities.some((e) => e.type === "account");
  const hasPhones = entities.some((e) => e.type === "phone");

  if (hasAccounts) {
    redactedFields.push("Số tài khoản thụ hưởng đầy đủ (đã che dạng mặt nạ)");
  }
  if (hasPhones) {
    redactedFields.push("Số điện thoại liên hệ đầy đủ (đã che dạng mặt nạ)");
  }
  redactedFields.push("Thông tin định danh cá nhân và lời khai gốc của người báo cáo");

  const tacticProfile =
    caseRow.tactic_profile && typeof caseRow.tactic_profile === "object"
      ? (caseRow.tactic_profile as unknown as TacticProfile)
      : null;

  return {
    case_id: caseRow.id,
    recipient,
    case_summary: caseRow.summary || "Báo cáo ca lừa đảo tài chính",
    tactic_profile: tacticProfile,
    scenario_family: caseRow.scenario_family,
    amount_vnd: caseRow.amount_vnd,
    transaction_time: caseRow.transaction_time ? caseRow.transaction_time.toISOString() : null,
    entities_masked: entitiesMasked,
    confirmed_links: confirmedLinks,
    evidence_excerpts: evidenceExcerpts,
    redacted_fields: redactedFields,
  };
}
