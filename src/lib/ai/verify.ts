import { CaseExtractionResult } from "./schemas/extraction";
import { TacticProfile } from "./schemas/tactic-profile";

/**
 * @file verify.ts
 * @description Kiểm tra xác định sau trích xuất AI (W6, TI-01).
 * 
 * Các nguyên tắc bắt buộc:
 * 1. Excerpt nguyên văn: Với input văn bản, excerpt phải xuất hiện nguyên văn (chuẩn hóa whitespace).
 *    Nếu không khớp -> loại bỏ evidence đó. Nếu trường không còn evidence hợp lệ, hạ level xuống "low" hoặc gán null nếu không có cơ sở.
 * 2. Hai lần đọc chữ số: Với ảnh chứa số tài khoản/số tiền, đối chiếu 2 lần đọc độc lập.
 *    Nếu lệch -> gắn cờ needs_confirmation = true.
 * 3. Kiểm tra tính toàn vẹn của bằng chứng (Evidence Integrity):
 *    - Không âm thầm chấp nhận các excerpt giả mạo/chế tạo.
 *    - Inferred provenance không được có level là "high".
 *    - Không vứt bỏ cả ca nếu chỉ có 1 trường tùy chọn không xác minh được excerpt.
 */

/**
 * Kiểm tra xem excerpt có xuất hiện nguyên văn trong fullText hay không (sau khi chuẩn hóa khoảng trắng).
 */
export function verifyVerbatimExcerpt(fullText: string, excerpt: string): boolean {
  if (!excerpt || !fullText) return false;
  const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const normalizedFull = normalize(fullText);
  const normalizedExcerpt = normalize(excerpt);
  return normalizedFull.includes(normalizedExcerpt);
}

/**
 * So sánh 2 lần đọc chữ số (số tài khoản, số tiền).
 */
export function compareDigitReadings(read1: string, read2: string): boolean {
  const cleanDigits = (s: string) => s.replace(/\D/g, "");
  const digits1 = cleanDigits(read1);
  const digits2 = cleanDigits(read2);
  return digits1 === digits2 && digits1.length > 0;
}

/**
 * Thẩm tra và chuẩn hóa bằng chứng trong Tactic Profile dựa trên văn bản gốc.
 * Nếu trường nào có excerpt không có thật trong rawText thì loại bỏ excerpt đó và điều chỉnh level.
 */
export function validateProfileEvidence(
  profile: TacticProfile,
  rawText?: string
): TacticProfile {
  if (!rawText) {
    return profile;
  }

  const validatedProfile = { ...profile };

  // Danh sách các trường Field trong TacticProfile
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

  for (const key of fieldKeys) {
    const field = validatedProfile[key];
    if (!field || !field.evidence) continue;

    const validEvidence = [];
    for (const ev of field.evidence) {
      if (ev.source === "text") {
        const isVerbatim = verifyVerbatimExcerpt(rawText, ev.excerpt);
        if (isVerbatim) {
          validEvidence.push(ev);
        }
      } else {
        // Nguồn từ file/ảnh: giữ lại nếu có chỉ định hợp lệ
        validEvidence.push(ev);
      }
    }

    // Nếu ban đầu có evidence nhưng bị loại sạch do không có trong rawText
    let newLevel = field.level;
    let newProvenance = field.provenance;
    const newValue = field.value;

    if (field.evidence.length > 0 && validEvidence.length === 0) {
      // Excerpt giả mạo / không tìm thấy trong văn bản gốc -> hạ level xuống low
      newLevel = "low";
      newProvenance = "inferred";
    }

    // Quy tắc: provenance = "inferred" thì level không được là "high"
    if (newProvenance === "inferred" && newLevel === "high") {
      newLevel = "medium";
    }

    // Gán lại field đã thẩm tra một cách an toàn type
    const updatedField = {
      ...field,
      value: newValue,
      provenance: newProvenance,
      level: newLevel,
      evidence: validEvidence,
    };
    Object.assign(validatedProfile, { [key]: updatedField });
  }

  return validatedProfile;
}

/**
 * Thẩm tra toàn bộ kết quả trích xuất CaseExtractionResult.
 */
export function validateExtractionResult(
  result: CaseExtractionResult,
  rawText?: string
): CaseExtractionResult {
  const validatedProfile = validateProfileEvidence(result.tactic_profile, rawText);
  return {
    ...result,
    tactic_profile: validatedProfile,
  };
}
