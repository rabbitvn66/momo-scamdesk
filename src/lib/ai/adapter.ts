import { z } from "zod";

/**
 * @file adapter.ts
 * @description ĐIỂM GỌI LLM DUY NHẤT trong toàn bộ hệ thống (W4).
 * 
 * Các tính năng bắt buộc:
 * - Timeout giới hạn (mặc định 15s).
 * - Retry tối đa 2 lần khi gặp lỗi mạng/5xx tạm thời.
 * - Cache kết quả theo hash đầu vào (bảng ai_cache) để tiết kiệm hạn mức.
 * - Rate limit & chặn khi vượt quota.
 * - Khi lỗi/hết hạn mức: trả trạng thái { status: "degraded", error: ... } thay vì làm sập trang.
 * - Validate chặt chẽ đầu ra bằng Zod schema.
 */

export interface GenerateStructuredOptions<T extends z.ZodTypeAny> {
  schema: T;
  system: string;
  input: string;
  images?: Array<{ mimeType: string; dataBase64: string }>;
  cacheKey?: string;
  timeoutMs?: number;
}

export type LLMResponse<T> =
  | { success: true; data: T; cached: boolean; degraded: false }
  | { success: false; data: null; error: string; degraded: true };

export async function generateStructured<T extends z.ZodTypeAny>(
  options: GenerateStructuredOptions<T>
): Promise<LLMResponse<z.infer<T>>> {
  // TODO: Tích hợp @google/genai với timeout, retry và tra bảng ai_cache
  console.log(`[AI Adapter] Gọi model với system length=${options.system.length}, input length=${options.input.length}`);
  return {
    success: false,
    data: null,
    error: "Chưa cấu hình API Key thật hoặc đang trong chế độ degraded",
    degraded: true,
  };
}
