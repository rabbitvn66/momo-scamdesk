import { generateStructured, type LLMResponse } from "./adapter";
import { CaseExtractionResultSchema, CaseExtractionResult } from "./schemas/extraction";
import { EXTRACT_PROMPT_V3 } from "./prompts/extract.v3";
import { DIGITS_PROMPT_V1 } from "./prompts/digits.v1";
import { DigitsReadingSchema, DigitsReading } from "./schemas/digits";
import { validateExtractionResult, compareDigitReadings } from "./verify";
import { normalizeEntityValue } from "../matching/normalize";

/**
 * @file extract.ts
 * @description Trích xuất thông tin có cấu trúc và Tactic Profile từ văn bản hoặc hình ảnh (W5, TI-01, Task T1 / B3, B7).
 *
 * Nguyên tắc và ngân sách:
 * - Đầu vào văn bản: tối đa 1 lần trích xuất (generateStructured với EXTRACT_PROMPT_V2).
 * - Đầu vào hình ảnh: tối đa 1 lần trích xuất tổng quan + 1 lần đọc chữ số thứ hai (DIGITS_PROMPT_V1).
 * - Không tự sửa giá trị khi hai lần đọc lệch; đánh dấu needs_confirmation = true và trả danh sách needs_confirmation_fields.
 * - Trả về null khi adapter thất bại (degraded/error).
 */

export interface ExtractCaseDetailsResult {
  result: CaseExtractionResult;
  needs_confirmation_fields: string[];
  ai_status?: "success" | "cached";
}

/**
 * Lần đọc chữ số thứ hai cho ảnh (Task T1 / B7):
 * Đọc số tài khoản, số tiền và thời gian giao dịch trực tiếp từ ảnh đính kèm.
 */
export async function readDigitsFromImage(
  images: Array<{ mimeType: string; dataBase64: string }>
): Promise<DigitsReading | null> {
  const response = await generateStructured({
    schema: DigitsReadingSchema,
    system: DIGITS_PROMPT_V1,
    input: "Đọc số tài khoản, số tiền giao dịch và thời gian giao dịch từ hình ảnh đính kèm",
    images,
  });

  return response.success ? response.data : null;
}

/**
 * Trích xuất chi tiết ca lừa đảo từ văn bản hoặc hình ảnh.
 * Ngân sách:
 * - Văn bản = 1 lần gọi LLM trích xuất.
 * - Ảnh = 1 lần trích xuất + 1 lần đọc chữ số độc lập.
 */
export async function extractCaseDetails(params: {
  rawText?: string;
  images?: Array<{ mimeType: string; dataBase64: string }>;
  auditScope?: "security_drill";
  cacheKey?: string;
  timeoutMs?: number;
  onResponse?: (response: LLMResponse<CaseExtractionResult>) => void;
}): Promise<ExtractCaseDetailsResult | null> {
  const inputContent =
    params.rawText && params.rawText.trim().length > 0
      ? params.rawText
      : "Báo cáo qua hình ảnh đính kèm";

  // Lần 1: Trích xuất tổng quan (văn bản và/hoặc ảnh)
  const extractionResponse = await generateStructured({
    schema: CaseExtractionResultSchema,
    system: EXTRACT_PROMPT_V3,
    input: inputContent,
    images: params.images,
    auditScope: params.auditScope,
    cacheKey: params.cacheKey,
    timeoutMs: params.timeoutMs,
  });
  params.onResponse?.(extractionResponse);

  if (!extractionResponse.success || !extractionResponse.data) {
    return null;
  }

  // 1. Thẩm tra và xác thực evidence/provenance với văn bản gốc
  const validated = validateExtractionResult(extractionResponse.data, params.rawText);

  // 2. Chuẩn hóa xác định các entity trích xuất được (đảm bảo không đổi value_raw)
  const normalizedEntities = (validated.entities || []).map((entity) => {
    const norm = normalizeEntityValue(entity.type, entity.value_raw);
    return {
      ...entity,
      value_normalized: norm.isValid ? norm.normalized : entity.value_raw.trim(),
      needs_confirmation: false,
    };
  });

  const needsConfirmationFields: string[] = [];

  // 3. Đọc chữ số lần 2 cho ảnh (Task T1 / B7)
  let entitiesWithConfirmation = normalizedEntities;

  if (params.images && params.images.length > 0) {
    const digitsSecondReading = await readDigitsFromImage(params.images);

    if (!digitsSecondReading) {
      // Đọc lần hai thất bại -> gắn cờ needs_confirmation cho toàn bộ entity account và amount_vnd
      entitiesWithConfirmation = normalizedEntities.map((entity) => {
        if (entity.type === "account") {
          return { ...entity, needs_confirmation: true };
        }
        return entity;
      });

      const hasAccount = normalizedEntities.some((e) => e.type === "account");
      if (hasAccount && !needsConfirmationFields.includes("account_number")) {
        needsConfirmationFields.push("account_number");
      }
      if (validated.amount_vnd !== null && !needsConfirmationFields.includes("amount_vnd")) {
        needsConfirmationFields.push("amount_vnd");
      }
    } else {
      // Đọc lần hai thành công -> so sánh đối chiếu chữ số
      let accountMismatch = false;

      entitiesWithConfirmation = normalizedEntities.map((entity) => {
        if (entity.type === "account") {
          const match = digitsSecondReading.account_number
            ? compareDigitReadings(entity.value_raw, digitsSecondReading.account_number)
            : false;
          if (!match) {
            accountMismatch = true;
            return { ...entity, needs_confirmation: true };
          }
        }
        return entity;
      });

      if (accountMismatch && !needsConfirmationFields.includes("account_number")) {
        needsConfirmationFields.push("account_number");
      }

      // So sánh số tiền amount_vnd
      if (validated.amount_vnd !== null) {
        const amountMatch = digitsSecondReading.amount_vnd
          ? compareDigitReadings(String(validated.amount_vnd), digitsSecondReading.amount_vnd)
          : false;
        if (!amountMatch && !needsConfirmationFields.includes("amount_vnd")) {
          needsConfirmationFields.push("amount_vnd");
        }
      }
    }
  }

  return {
    result: {
      ...validated,
      entities: entitiesWithConfirmation,
    },
    needs_confirmation_fields: needsConfirmationFields,
    ai_status: extractionResponse.cached ? "cached" : "success",
  };
}
