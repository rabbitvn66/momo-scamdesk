import { TacticProfile } from "../ai/schemas/tactic-profile";
import { FieldComparisonResult } from "../ai/schemas/link-candidate";

/**
 * @file fields.ts
 * @description So sánh xác định các trường enum giữa hai Tactic Profile bằng hàm thuần (W7, Task T3 / 5.3).
 * Các trường enum: attack_vector, impersonated_role, requested_action, requested_tool, payment_channel.
 *
 * Quy tắc:
 * - Một bên null -> "unknown" (bị loại khỏi mẫu số khi tính điểm).
 * - Bằng nhau -> "match".
 * - Khác nhau -> "different".
 * - Lý do bằng tiếng Việt ngắn gọn.
 * - evidence_a / evidence_b lấy excerpt đầu tiên nếu có.
 */

export const ENUM_FIELDS = [
  "attack_vector",
  "impersonated_role",
  "requested_action",
  "requested_tool",
  "payment_channel",
] as const;

export type EnumField = (typeof ENUM_FIELDS)[number];

const FIELD_LABELS_VI: Record<EnumField, string> = {
  attack_vector: "Phương thức tiếp cận",
  impersonated_role: "Vai trò mạo danh",
  requested_action: "Hành động yêu cầu",
  requested_tool: "Công cụ yêu cầu sử dụng",
  payment_channel: "Kênh chuyển tiền",
};

/**
 * So sánh 5 trường enum giữa profile A và profile B.
 */
export function compareEnumFields(
  a: TacticProfile,
  b: TacticProfile
): FieldComparisonResult[] {
  const results: FieldComparisonResult[] = [];

  for (const field of ENUM_FIELDS) {
    const fieldA = a[field];
    const fieldB = b[field];

    const valA = fieldA?.value ?? null;
    const valB = fieldB?.value ?? null;

    const evidenceA = fieldA?.evidence?.[0]?.excerpt ?? null;
    const evidenceB = fieldB?.evidence?.[0]?.excerpt ?? null;

    const label = FIELD_LABELS_VI[field];

    if (valA === null || valB === null) {
      results.push({
        field,
        status: "unknown",
        reason: `${label}: Thiếu dữ liệu ở ít nhất một ca (${valA ?? "không rõ"} vs ${valB ?? "không rõ"})`,
        evidence_a: evidenceA,
        evidence_b: evidenceB,
      });
    } else if (valA === valB) {
      results.push({
        field,
        status: "match",
        reason: `${label}: Trùng khớp (${valA})`,
        evidence_a: evidenceA,
        evidence_b: evidenceB,
      });
    } else {
      results.push({
        field,
        status: "different",
        reason: `${label}: Khác nhau (${valA} vs ${valB})`,
        evidence_a: evidenceA,
        evidence_b: evidenceB,
      });
    }
  }

  return results;
}
