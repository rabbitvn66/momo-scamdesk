import { ActionPackageRecipient } from "../ai/schemas/package";
import { TacticProfileSchema, type TacticProfile } from "../ai/schemas/tactic-profile";
import { maskIdentifier } from "../matching/normalize";

/**
 * @file input.ts
 * @description Chuẩn bị dữ liệu gửi LLM để sinh Owner Action Package (hàm thuần xác định).
 *
 * Nguyên tắc bảo mật & quyền riêng tư:
 * - Che định danh trong MỌI chuỗi gửi LLM bằng maskKnownIdentifiers (thay value_normalized
 *   và các dạng bỏ khoảng trắng/dấu chấm bằng value_masked).
 * - Áp dụng che lên: case_summary, evidence_excerpts, distinctive_markers, url_pattern và
 *   các trường văn bản trong tactic_profile.
 * - Entities gửi LLM chỉ ở dạng masked (value_masked), KHÔNG gửi raw value hay value_normalized.
 * - Chỉ các liên kết có trạng thái confirmed_link mới được đưa vào ngữ cảnh liên kết chéo.
 * - KHÔNG đưa toàn văn raw_text của người dùng vào prompt; ưu tiên summary, profile và excerpts.
 * - Danh sách redacted_fields suy ra từ entities THỰC SỰ có trong ca (theo type), không dùng danh sách cứng.
 */

export interface IdentifierToMask {
  value_normalized: string;
  value_masked: string;
  type?: string;
}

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
  outcome?: string | null;
}

export interface BuiltPackageInput {
  case_id: string;
  recipient: ActionPackageRecipient;
  case_summary: string;
  tactic_profile: TacticProfile | null;
  scenario_family: string | null;
  amount_vnd: number | null;
  transaction_time: string | null;
  case_outcome?: string | null;
  unverified_evidence_count?: number;
  entities_masked: PackageInputEntity[];
  confirmed_links: PackageInputLink[];
  evidence_excerpts: string[];
  redacted_fields: string[];
}

export function verifiedEvidenceLines(excerpts: string[]): string[] {
  return excerpts.map(exc => `Trích đoạn văn bản đã đối chiếu (đã che): "${exc}"`);
}

/**
 * Hàm thuần che các định danh đã biết trong văn bản.
 * Thay thế mọi lần xuất hiện của value_normalized (và dạng đã bỏ khoảng trắng / dấu chấm)
 * bằng value_masked tương ứng.
 */
export function maskKnownIdentifiers(
  text: string,
  entities: IdentifierToMask[]
): string {
  if (!text || typeof text !== "string" || entities.length === 0) {
    return text;
  }

  let maskedText = text;

  // Sắp xếp các định danh theo chiều dài giảm dần để tránh việc chuỗi con ngắn thay thế trước
  const sortedEntities = [...entities].sort(
    (a, b) => (b.value_normalized?.length || 0) - (a.value_normalized?.length || 0)
  );

  for (const ent of sortedEntities) {
    const val = ent.value_normalized;
    if (!val || val.length < 3) continue;
    const masked = ent.value_masked && ent.value_masked.toLowerCase() !== val.toLowerCase() ? ent.value_masked : maskIdentifier(val);

    // 1. Dạng nguyên bản của value_normalized
    const escapedVal = val.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regexVal = new RegExp(escapedVal, "gi");
    maskedText = maskedText.replace(regexVal, () => masked);

    // 2. Dạng đã bỏ khoảng trắng / dấu chấm nếu có
    const stripped = val.replace(/[\s.]/g, "");
    if (stripped !== val && stripped.length >= 3) {
      const escapedStripped = stripped.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regexStripped = new RegExp(escapedStripped, "gi");
      maskedText = maskedText.replace(regexStripped, () => masked);
    }
    if (/^\d{6,}$/.test(stripped)) {
      const separated = new RegExp("(?<!\\d)" + stripped.split("").join("[ .-]*") + "(?!\\d)", "g");
      maskedText = maskedText.replace(separated, () => masked);
    }
  }

  return maskedText;
}

export function redactPackageText(text: string, identifiers: IdentifierToMask[]): string {
  return maskKnownIdentifiers(text, identifiers)
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email đã che]")
    .replace(/https?:\/\/[^\s<>"']+/gi, "[đường dẫn đã che]")
    .replace(/\b(?:[a-z0-9-]+\.)+(?:example|com|net|org|vn|io|info|xyz|top|site)\b/gi, "[tên miền đã che]")
    .replace(/\bDEMO-(?:ACC|PHONE|CARD|CCCD|ID)-[A-Z0-9-]+\b/gi, "[định danh mẫu đã che]")
    .replace(/\b\d{9,}\b(?!\s*(?:VND|VNĐ|đồng|₫)\b)/gi, "[dãy số đã che]")
    .replace(/(?<![\d.,-])\b(?:0|84)(?:[ .-]*\d){8,10}\b(?!\s*(?:VND|VNĐ|đồng|₫)\b)/gi, "[số liên hệ đã che]");
}

/**
 * Đệ quy che định danh trong toàn bộ cấu trúc TacticProfile
 */
export function maskTacticProfile(
  profile: TacticProfile | null,
  entities: IdentifierToMask[]
): TacticProfile | null {
  if (!profile || typeof profile !== "object") {
    return profile;
  }

  function walk(value: unknown): unknown {
    if (typeof value === "string") return redactPackageText(value, entities);
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, walk(item)]));
    return value;
  }
  return walk(profile) as TacticProfile;
}

export function buildPackageInput(params: {
  recipient: ActionPackageRecipient;
  caseRow: CaseRowForPackage;
  entities: Array<{ type: string; value_normalized?: string; value_masked: string; bank?: string | null }>;
  evidence: Array<{ field_path: string; source: string; excerpt?: string | null; verified_verbatim?: boolean | null; provenance?: string }>;
  links: Array<{ status: string; case_a: string; case_b: string; score: number }>;
}): BuiltPackageInput {
  const { recipient, caseRow, entities, evidence, links } = params;

  // Chuẩn bị danh sách định danh cần che
  const identifiersToMask: IdentifierToMask[] = entities
    .filter((e) => e.value_normalized)
    .map((e) => ({
      value_normalized: e.value_normalized as string,
      value_masked: e.value_masked,
      type: e.type,
    }));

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
    value_masked: redactPackageText(e.value_masked || (e.value_normalized ? maskIdentifier(e.value_normalized) : "****"), identifiersToMask),
    bank: e.bank ? redactPackageText(e.bank, identifiersToMask) : null,
  }));

  // 3. Lấy excerpts từ evidence và che định danh đầy đủ
  const verified = evidence.filter(ev => ev.source === "text" && ev.verified_verbatim === true && ev.provenance !== "inferred");
  const rawExcerpts = verified
    .map((ev) => ev.excerpt)
    .filter((exc): exc is string => typeof exc === "string" && exc.trim().length > 0);

  const evidenceExcerpts = rawExcerpts.map((exc) =>
    redactPackageText(exc, identifiersToMask)
  );

  // 4. Che định danh trong case_summary
  const rawSummary = caseRow.summary || "Hồ sơ cần đối chiếu";
  const maskedSummary = redactPackageText(rawSummary, identifiersToMask);

  // 5. Che định danh trong tactic_profile
  const parsedProfile = TacticProfileSchema.safeParse(caseRow.tactic_profile);
  // The profile carries hypotheses, not verified excerpts. Keep provenance but remove
  // embedded excerpts; verified text is supplied separately from evidence_refs.
  const strippedProfile = parsedProfile.success ? TacticProfileSchema.safeParse(Object.fromEntries(Object.entries(parsedProfile.data).map(([key, value]) => [key, typeof value === "object" && value !== null && "evidence" in value ? { ...value, evidence: [] } : value]))) : null;
  const rawTacticProfile = strippedProfile?.success ? strippedProfile.data : null;
  const maskedTacticProfile = maskTacticProfile(rawTacticProfile, identifiersToMask);

  // 6. Danh sách redacted_fields suy ra từ entities THỰC SỰ có trong ca (theo type)
  const redactedFields: string[] = [];
  const hasAccounts = entities.some((e) => e.type === "account");
  const hasPhones = entities.some((e) => e.type === "phone");
  const hasUrls = entities.some((e) => e.type === "url");
  const hasDomains = entities.some((e) => e.type === "domain");

  if (hasAccounts) {
    redactedFields.push("Số tài khoản thụ hưởng đầy đủ (đã che)");
  }
  if (hasPhones) {
    redactedFields.push("Số điện thoại liên hệ đầy đủ (đã che)");
  }
  if (hasUrls) {
    redactedFields.push("Đường dẫn URL liên kết đầy đủ (đã che)");
  }
  if (hasDomains) {
    redactedFields.push("Tên miền website đầy đủ (đã che)");
  }
  redactedFields.push("Không đưa toàn văn lời khai gốc vào yêu cầu soạn thảo; dùng tóm tắt và trích đoạn đã rà soát định danh.");

  return {
    case_id: caseRow.id,
    recipient,
    case_summary: maskedSummary,
    tactic_profile: maskedTacticProfile,
    scenario_family: caseRow.scenario_family,
    amount_vnd: caseRow.amount_vnd,
    transaction_time: caseRow.transaction_time ? caseRow.transaction_time.toISOString() : null,
    case_outcome: caseRow.outcome ?? null,
    unverified_evidence_count: evidence.length - verified.length,
    entities_masked: entitiesMasked,
    confirmed_links: confirmedLinks,
    evidence_excerpts: evidenceExcerpts,
    redacted_fields: redactedFields,
  };
}
