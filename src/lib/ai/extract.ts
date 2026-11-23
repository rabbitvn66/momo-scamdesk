import { generateStructured } from "./adapter";
import { CaseExtractionResultSchema, CaseExtractionResult } from "./schemas/extraction";
import { EXTRACT_PROMPT_V1 } from "./prompts/extract.v1";

/**
 * @file extract.ts
 * @description Trích xuất thông tin có cấu trúc và Tactic Profile từ văn bản hoặc hình ảnh (W5).
 */

export async function extractCaseDetails(params: {
  rawText?: string;
  images?: Array<{ mimeType: string; dataBase64: string }>;
}): Promise<CaseExtractionResult | null> {
  const result = await generateStructured({
    schema: CaseExtractionResultSchema,
    system: EXTRACT_PROMPT_V1,
    input: params.rawText || "Dữ liệu hình ảnh tải lên",
    images: params.images,
  });

  if (result.success) {
    return result.data;
  }
  return null;
}
