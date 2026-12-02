import { generateStructured } from "./adapter";
import { ActionPackageContentSchema, ActionPackageContent } from "./schemas/package";
import { PACKAGE_PROMPT_V2 } from "./prompts/package.v2";
import { ACTION_PACKAGE_TEMPLATES } from "../packages/templates";
import type { StoredPackageContent } from "../packages/workflow";
import { PACKAGE_DISCLAIMER, recipientLabel, prepareStoredPackageContent } from "../packages/storage";
import { displayLabel } from "../analyst/labels";
import { BuiltPackageInput, maskKnownIdentifiers, IdentifierToMask } from "../packages/input";

/**
 * @file package.ts
 * @description Soạn thảo bản nháp Owner Action Package từ mẫu và hồ sơ ca (W8, Task T1 / B3, Task T4, T4-fix).
 *
 * Quy tắc an toàn & kiểm soát code:
 * - Gọi generateStructured với PACKAGE_PROMPT_V2.
 * - Code kiểm tra bắt buộc: các required_fields của template phải có nội dung; nếu thiếu -> tự động thêm vào missing_fields (không tin LLM).
 * - Quét toàn bộ content trả về từ LLM (mọi section) bằng maskKnownIdentifiers để che lại nếu LLM chép lại định danh đầy đủ.
 * - Luôn giữ nhãn illustrative và disclaimer cảnh báo.
 * - Khi LLM degraded: tự động fallback tạo bản nháp từ khung mẫu điền sẵn bằng dữ kiện xác định, liệt kê phần AI chưa soạn vào missing_fields.
 * - Không bao giờ ném ngoại lệ (throw) ra ngoài.
 */

/**
 * Quét và che các định danh đã biết trong toàn bộ cấu trúc ActionPackageContent
 */
export function maskPackageContent(
  content: ActionPackageContent,
  identifiers: IdentifierToMask[]
): ActionPackageContent {
  if (!identifiers || identifiers.length === 0) {
    return content;
  }

  const maskArray = (arr: string[]) =>
    arr.map((item) => maskKnownIdentifiers(item, identifiers));

  return {
    ...content,
    title: maskKnownIdentifiers(content.title, identifiers),
    recipient_label: maskKnownIdentifiers(content.recipient_label, identifiers),
    executive_summary: maskKnownIdentifiers(content.executive_summary, identifiers),
    facts_established: maskArray(content.facts_established),
    evidence_summary: maskArray(content.evidence_summary),
    recommended_actions: maskArray(content.recommended_actions),
    missing_fields: maskArray(content.missing_fields),
    redacted_fields: maskArray(content.redacted_fields),
    disclaimer: maskKnownIdentifiers(content.disclaimer, identifiers),
  };
}

/**
 * Tạo bản nháp fallback xác định khi LLM degraded
 */
export function buildFallbackPackageDraft(
  input: BuiltPackageInput
): StoredPackageContent {
  const template = ACTION_PACKAGE_TEMPLATES[input.recipient];
  const isLegal = input.recipient === "legal";

  const facts: string[] = [
    `Hồ sơ ca: ${input.case_summary}`,
    input.amount_vnd !== null ? `Số tiền ghi nhận: ${input.amount_vnd.toLocaleString("vi-VN")} VND` : "Số tiền: Chưa xác định",
    input.scenario_family ? `Nhóm thủ đoạn ghi nhận: ${displayLabel(input.scenario_family)}` : "Nhóm thủ đoạn: Đang xác minh",
    `Kết luận hồ sơ: ${displayLabel(input.case_outcome)}`,
  ];

  if (input.entities_masked.length > 0) {
    facts.push(
      `Định danh liên quan: ${input.entities_masked.map((e) => `${displayLabel(e.type)}: ${e.value_masked}`).join(", ")}`
    );
  }

  const evidence: string[] = input.evidence_excerpts.length > 0
    ? input.evidence_excerpts.slice(0, 5).map((exc) => `Trích đoạn văn bản đã đối chiếu (đã che): "${exc}"`)
    : [];

  if (input.confirmed_links.length > 0) {
    evidence.push(
      `Có ${input.confirmed_links.length} liên kết hồ sơ được chuyên viên xác nhận.`
    );
  }

  const recommendations: string[] = input.case_outcome === "not_scam"
    ? ["Lưu kết luận không phải lừa đảo; chỉ rà soát bổ sung khi có căn cứ mới. Không đề nghị kiểm soát định danh chỉ dựa vào hồ sơ này."]
    : isLegal
    ? [
        "Hoàn thiện công văn đề nghị cung cấp thông tin tài khoản thụ hưởng gửi ngân hàng đối tác theo kênh phối hợp.",
        "Lưu trữ và niêm phong các trích xuất bằng chứng số phục vụ yêu cầu phối hợp từ cơ quan điều tra.",
      ]
    : [
        "Rà soát các giao dịch nội bộ liên quan đến danh sách tài khoản thụ hưởng đã xác định.",
        "Cân nhắc theo dõi tăng cường khi có đủ căn cứ và được người có thẩm quyền duyệt.",
        "Cảnh báo luồng giao dịch đáng ngờ tương tự trên hệ thống phòng chống gian lận.",
      ];

  const missingFields: string[] = [
    ...(input.case_outcome === "not_scam" ? [] : ["Nội dung phân tích tự động (AI tạm thời gián đoạn - tạo từ khung mẫu xác định)"]),
    ...(input.evidence_excerpts.length === 0 ? ["Chưa có trích đoạn văn bản được xác minh trong dữ liệu soạn thảo"] : []),
    ...(input.unverified_evidence_count ? ["Có trích đoạn chưa được kiểm chứng, cần đối chiếu tài liệu gốc"] : []),
    "Thông tin đối soát độc lập cần chuyên viên kiểm tra nếu có liên quan",
  ];

  return {
    title: `[Dự thảo] ${template.name} - Ca ${input.case_id.slice(0, 8)}`,
    recipient_label: recipientLabel(input.recipient),
    generation_mode: input.case_outcome === "not_scam" ? "template" : "fallback",
    executive_summary: `Bản nháp từ khung mẫu: ${input.case_summary}. Kết luận hồ sơ: ${displayLabel(input.case_outcome)}. Cần chuyên viên đối chiếu trước khi sử dụng.`,
    facts_established: facts,
    evidence_summary: evidence,
    recommended_actions: recommendations,
    missing_fields: missingFields,
    redacted_fields: input.redacted_fields,
    disclaimer: PACKAGE_DISCLAIMER,
  };
}

/**
 * Soạn thảo bản nháp Owner Action Package
 */
export async function draftActionPackage(
  input: BuiltPackageInput,
  identifiersToMask: IdentifierToMask[] = []
): Promise<StoredPackageContent> {
  const template = ACTION_PACKAGE_TEMPLATES[input.recipient];
  // A closed not-scam conclusion must not turn into an AI accusation.
  if (input.case_outcome === "not_scam") return prepareStoredPackageContent(buildFallbackPackageDraft(input), input.recipient, identifiersToMask);

  try {
    const result = await generateStructured({
      schema: ActionPackageContentSchema,
      system: PACKAGE_PROMPT_V2,
      input: JSON.stringify(input),
    });

    if (!result.success || !result.data) {
      // LLM degraded -> fallback sang khung mẫu điền sẵn bằng dữ kiện xác định
      const fallback = buildFallbackPackageDraft(input);
      return prepareStoredPackageContent(fallback, input.recipient, identifiersToMask);
    }

    const draft = result.data;

    // 1. Code thẩm định bắt buộc: mọi required_fields của mẫu phải có nội dung
    const missingByCode: string[] = [...(draft.missing_fields || [])];

    for (const reqField of template.required_fields) {
      const fieldValue = (draft as Record<string, unknown>)[reqField];
      const isEmptyArray = Array.isArray(fieldValue) && fieldValue.length === 0;
      const isEmptyString = typeof fieldValue === "string" && fieldValue.trim().length === 0;
      const isMissing = fieldValue === undefined || fieldValue === null || isEmptyArray || isEmptyString;

      if (isMissing) {
        missingByCode.push(`Trường bắt buộc theo mẫu [${reqField}] chưa có dữ liệu hoàn chỉnh`);
      }
    }

    // 2. Ghi đè redacted_fields bằng code
    const combinedRedactions = Array.from(
      new Set(input.redacted_fields)
    );

    // 3. Đảm bảo disclaimer và nhãn illustrative luôn hiện diện
    const secureDisclaimer = draft.disclaimer.includes("illustrative")
      ? draft.disclaimer
      : `${draft.disclaimer} (illustrative - Tài liệu minh họa tự xây dựng)`;

    const sanitizedDraft: ActionPackageContent = {
      ...draft,
      evidence_summary: input.evidence_excerpts.length ? draft.evidence_summary : [],
      missing_fields: Array.from(new Set([...missingByCode, ...(input.evidence_excerpts.length ? [] : ["Chưa có trích đoạn văn bản được xác minh trong dữ liệu soạn thảo"]), ...(input.unverified_evidence_count ? ["Có trích đoạn chưa được kiểm chứng, cần đối chiếu tài liệu gốc"] : [])])),
      redacted_fields: combinedRedactions,
      disclaimer: secureDisclaimer,
    };

    // 4. Quét lại toàn bộ content để che nếu LLM tự chép lại số tài khoản / SĐT đầy đủ
    return prepareStoredPackageContent({ ...sanitizedDraft, generation_mode: "ai" }, input.recipient, identifiersToMask);
  } catch {
    console.error("[draftActionPackage Error]");
    const fallback = buildFallbackPackageDraft(input);
    return prepareStoredPackageContent(fallback, input.recipient, identifiersToMask);
  }
}
