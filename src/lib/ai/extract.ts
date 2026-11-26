import { generateStructured } from "./adapter";
import { CaseExtractionResultSchema, CaseExtractionResult } from "./schemas/extraction";
import { EXTRACT_PROMPT_V1 } from "./prompts/extract.v1";
import { validateExtractionResult } from "./verify";
import { normalizeEntityValue } from "../matching/normalize";

/**
 * @file extract.ts
 * @description Trích xuất thông tin có cấu trúc và Tactic Profile từ văn bản hoặc hình ảnh (W5, TI-01).
 * 
 * Bắt buộc:
 * - Sử dụng generateStructured() adapter.
 * - Giữ nguyên chữ ký hàm (public signature).
 * - Validate toàn bộ model output qua CaseExtractionResultSchema (Zod).
 * - Trả về null khi adapter thất bại (degraded/error).
 * - Thẩm tra bằng chứng qua validateExtractionResult (không tự chế excerpt).
 * - Chuẩn hóa các entities qua hàm chuẩn hóa xác định.
 */

export async function extractCaseDetails(params: {
  rawText?: string;
  images?: Array<{ mimeType: string; dataBase64: string }>;
}): Promise<CaseExtractionResult | null> {
  const inputContent = params.rawText && params.rawText.trim().length > 0
    ? params.rawText
    : "Báo cáo qua hình ảnh đính kèm";

  const result = await generateStructured({
    schema: CaseExtractionResultSchema,
    system: EXTRACT_PROMPT_V1,
    input: inputContent,
    images: params.images,
  });

  if (!result.success || !result.data) {
    return null;
  }

  // 1. Thẩm tra và xác thực evidence/provenance với văn bản gốc
  const validated = validateExtractionResult(result.data, params.rawText);

  // 2. Chuẩn hóa xác định các entity trích xuất được (đảm bảo không đổi value_raw)
  const normalizedEntities = (validated.entities || []).map((entity) => {
    const norm = normalizeEntityValue(entity.type, entity.value_raw);
    return {
      ...entity,
      value_normalized: norm.isValid ? norm.normalized : entity.value_raw.trim(),
    };
  });

  return {
    ...validated,
    entities: normalizedEntities,
  };
}
