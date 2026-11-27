import { generateStructured } from "./adapter";
import { ActionPackageContentSchema, ActionPackageContent } from "./schemas/package";
import { PACKAGE_PROMPT_V2 } from "./prompts/package.v2";
import { ACTION_PACKAGE_TEMPLATES } from "../packages/templates";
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
): ActionPackageContent {
  const template = ACTION_PACKAGE_TEMPLATES[input.recipient];
  const isLegal = input.recipient === "legal";

  const facts: string[] = [
    `Hồ sơ ca: ${input.case_summary}`,
    input.amount_vnd ? `Số tiền thiệt hại ước tính: ${input.amount_vnd.toLocaleString("vi-VN")} VND` : "Số tiền thiệt hại: Chưa xác định",
    input.scenario_family ? `Phân loại thủ đoạn: ${input.scenario_family}` : "Phân loại thủ đoạn: Đang xác minh",
  ];

  if (input.entities_masked.length > 0) {
    facts.push(
      `Định danh liên quan: ${input.entities_masked.map((e) => `${e.type}: ${e.value_masked}`).join(", ")}`
    );
  }

  const evidence: string[] = input.evidence_excerpts.length > 0
    ? input.evidence_excerpts.slice(0, 5).map((exc) => `Trích xuất tài liệu: "${exc}"`)
    : ["Tài liệu và hình ảnh đang được lưu trữ đối soát nội bộ."];

  if (input.confirmed_links.length > 0) {
    evidence.push(
      `Đã phát hiện liên kết đã xác nhận (confirmed) với ${input.confirmed_links.length} ca khác trong cùng mạng lưới.`
    );
  }

  const recommendations: string[] = isLegal
    ? [
        "Hoàn thiện công văn đề nghị cung cấp thông tin tài khoản thụ hưởng gửi ngân hàng đối tác theo kênh phối hợp.",
        "Lưu trữ và niêm phong các trích xuất bằng chứng số phục vụ yêu cầu phối hợp từ cơ quan điều tra.",
      ]
    : [
        "Rà soát các giao dịch nội bộ liên quan đến danh sách tài khoản thụ hưởng đã xác định.",
        "Cân nhắc đưa các tài khoản vào danh sách theo dõi tăng cường (Watchlist) có người duyệt.",
        "Cảnh báo luồng giao dịch đáng ngờ tương tự trên hệ thống phòng chống gian lận.",
      ];

  const missingFields: string[] = [
    "Nội dung phân tích chuyên sâu tự động (AI tạm thời gián đoạn - tạo từ khung mẫu xác định)",
    "Báo cáo đối soát độc lập từ ngân hàng chuyển tiền",
  ];

  return {
    title: `[Dự thảo] ${template.name} - Ca ${input.case_id.slice(0, 8)}`,
    recipient_label: isLegal ? "Bộ phận Pháp chế & Tuân thủ" : "Trưởng bộ phận Quản lý Rủi ro (Risk Lead)",
    executive_summary: `Bản nháp dự thảo từ khung mẫu cho ${input.case_summary}. Hệ thống ghi nhận dấu hiệu gian lận cần rà soát kiểm soát.`,
    facts_established: facts,
    evidence_summary: evidence,
    recommended_actions: recommendations,
    missing_fields: missingFields,
    redacted_fields: input.redacted_fields,
    disclaimer: "Tài liệu minh họa do hệ thống hỗ trợ soạn thảo (illustrative) - Không có giá trị pháp lý tự động. Cần người có thẩm quyền rà soát và phê duyệt.",
  };
}

/**
 * Soạn thảo bản nháp Owner Action Package
 */
export async function draftActionPackage(
  input: BuiltPackageInput,
  identifiersToMask: IdentifierToMask[] = []
): Promise<ActionPackageContent> {
  const template = ACTION_PACKAGE_TEMPLATES[input.recipient];

  try {
    const result = await generateStructured({
      schema: ActionPackageContentSchema,
      system: PACKAGE_PROMPT_V2,
      input: JSON.stringify(input),
    });

    if (!result.success || !result.data) {
      // LLM degraded -> fallback sang khung mẫu điền sẵn bằng dữ kiện xác định
      const fallback = buildFallbackPackageDraft(input);
      return maskPackageContent(fallback, identifiersToMask);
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
      new Set([...input.redacted_fields, ...(draft.redacted_fields || [])])
    );

    // 3. Đảm bảo disclaimer và nhãn illustrative luôn hiện diện
    const secureDisclaimer = draft.disclaimer.includes("illustrative")
      ? draft.disclaimer
      : `${draft.disclaimer} (illustrative - Tài liệu minh họa tự xây dựng)`;

    const sanitizedDraft: ActionPackageContent = {
      ...draft,
      missing_fields: Array.from(new Set(missingByCode)),
      redacted_fields: combinedRedactions,
      disclaimer: secureDisclaimer,
    };

    // 4. Quét lại toàn bộ content để che nếu LLM tự chép lại số tài khoản / SĐT đầy đủ
    return maskPackageContent(sanitizedDraft, identifiersToMask);
  } catch (err) {
    console.error("[draftActionPackage Error]:", err);
    const fallback = buildFallbackPackageDraft(input);
    return maskPackageContent(fallback, identifiersToMask);
  }
}
