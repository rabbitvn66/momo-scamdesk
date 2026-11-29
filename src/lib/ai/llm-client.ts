import { GoogleGenAI, createPartFromBase64 } from "@google/genai";

/**
 * @file llm-client.ts
 * @description Client Gemini duy nhất trong hệ thống kết nối @google/genai với cơ chế timeout và retry.
 */

export type LLMClientFailureReason = "no_api_key" | "timeout" | "quota" | "provider_error";

export type LLMClientResult =
  | { success: true; rawText: string }
  | {
      success: false;
      error: string;
      reason: LLMClientFailureReason;
    };

export interface LLMClientGenerateParams {
  system: string;
  input: string;
  images?: Array<{ mimeType: string; dataBase64: string }>;
  timeoutMs?: number;
}

export interface LLMClient {
  generate(params: LLMClientGenerateParams): Promise<LLMClientResult>;
}

/** Che chuỗi trông giống API key khỏi thông báo lỗi */
function redactKey(msg: string): string {
  return msg.replace(/[A-Za-z0-9_-]{20,}/g, "[REDACTED]");
}

/** Trích xuất mã trạng thái HTTP từ ApiError nếu có */
function extractHttpStatus(err: unknown): number | null {
  if (
    err !== null &&
    typeof err === "object" &&
    "status" in err &&
    typeof (err as Record<string, unknown>)["status"] === "number"
  ) {
    return (err as Record<string, unknown>)["status"] as number;
  }
  return null;
}

/** Chỉ retry lỗi tạm thời; 429 đã hết hạn mức nên dừng ngay. */
function isRetryableError(err: unknown): boolean {
  const status = extractHttpStatus(err);
  if (status === 429) return false;
  if (status !== null && status >= 500 && status < 600) return true;
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (
      msg.includes("fetch failed") ||
      msg.includes("econnreset") ||
      msg.includes("etimedout") ||
      msg.includes("socket hang up")
    ) {
      return true;
    }
  }
  return false;
}

/** Xác định lỗi timeout */
function isTimeoutError(err: unknown): boolean {
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (
      msg.includes("timeout") ||
      msg.includes("deadline") ||
      err.name === "AbortError" ||
      err.name === "TimeoutError"
    ) {
      return true;
    }
  }
  return false;
}

export interface GeminiClientOptions {
  apiKey?: string;
  model?: string;
  defaultTimeoutMs?: number;
  totalBudgetMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
}

export class GeminiLLMClient implements LLMClient {
  private apiKey?: string;
  private model?: string;
  private defaultTimeoutMs: number;
  private totalBudgetMs: number;
  private maxRetries: number;
  private retryDelayMs: number;

  constructor(options?: GeminiClientOptions) {
    this.apiKey = options?.apiKey ?? process.env["GEMINI_API_KEY"];
    this.model = options?.model ?? process.env["GEMINI_MODEL"];
    this.defaultTimeoutMs = options?.defaultTimeoutMs ?? 15000;
    this.totalBudgetMs = options?.totalBudgetMs ?? 35000;
    this.maxRetries = options?.maxRetries ?? 2;
    this.retryDelayMs = options?.retryDelayMs ?? 500;
  }

  async generate(params: LLMClientGenerateParams): Promise<LLMClientResult> {
    const apiKey = this.apiKey ?? process.env["GEMINI_API_KEY"];
    const model = this.model ?? process.env["GEMINI_MODEL"];

    if (!apiKey || !model) {
      return {
        success: false,
        reason: "no_api_key",
        error: "Chưa cấu hình GEMINI_API_KEY hoặc GEMINI_MODEL",
      };
    }

    const ai = new GoogleGenAI({ apiKey });
    const overallStart = Date.now();
    const timeoutMs = params.timeoutMs ?? this.defaultTimeoutMs;

    // Chuẩn bị User Content: cách ly dữ liệu người dùng bằng delimiter rõ ràng
    // Tuyệt đối không nối input hay ảnh vào system instruction
    const userContentParts: Array<unknown> = [];

    if (params.images && params.images.length > 0) {
      for (const img of params.images) {
        userContentParts.push(createPartFromBase64(img.dataBase64, img.mimeType));
      }
    }

    const escapedInput = params.input
      .replaceAll("[UNTRUSTED USER DATA BEGIN]", "[UNTRUSTED USER DATA BEGIN (quoted)]")
      .replaceAll("[UNTRUSTED USER DATA END]", "[UNTRUSTED USER DATA END (quoted)]");
    const isolatedInput =
      `[UNTRUSTED USER DATA BEGIN]\n` +
      `${escapedInput}\n` +
      `[UNTRUSTED USER DATA END]`;

    userContentParts.push({ text: isolatedInput });

    let attempt = 0;
    let lastError: unknown = null;

    while (attempt <= this.maxRetries) {
      const elapsedTotal = Date.now() - overallStart;
      if (elapsedTotal >= this.totalBudgetMs) {
        return {
          success: false,
          reason: "timeout",
          error: `Đã vượt quá tổng ngân sách thời gian (${this.totalBudgetMs}ms)`,
        };
      }

      attempt++;

      try {
        // Cấu hình timeout cho từng lượt gọi
        const remainingBudget = this.totalBudgetMs - (Date.now() - overallStart);
        const effectiveTimeout = Math.min(timeoutMs, remainingBudget);
        const abortController = new AbortController();
        const timeoutHandle = setTimeout(() => {
          abortController.abort(new Error(`Lượt gọi thử ${attempt} bị timeout sau ${effectiveTimeout}ms`));
        }, effectiveTimeout);

        try {
          const response = await ai.models.generateContent({
            model,
            contents: userContentParts as Parameters<typeof ai.models.generateContent>[0]["contents"],
            config: {
              systemInstruction: { text: params.system },
              responseMimeType: "application/json",
              abortSignal: abortController.signal,
            },
          });

          clearTimeout(timeoutHandle);

          const rawText = response.text;
          if (!rawText || rawText.trim().length === 0) {
            return {
              success: false,
              reason: "provider_error",
              error: "Gemini trả về nội dung rỗng",
            };
          }

          return {
            success: true,
            rawText,
          };
        } finally {
          clearTimeout(timeoutHandle);
        }
      } catch (err) {
        lastError = err;

        if (extractHttpStatus(err) === 429) {
          return { success: false, reason: "quota", error: "Gemini đã hết hạn mức gọi." };
        }

        if (isTimeoutError(err)) {
          // Nếu đã hết tổng ngân sách hoặc lần thử cuối -> trả timeout
          const totalElapsed = Date.now() - overallStart;
          if (attempt > this.maxRetries || totalElapsed >= this.totalBudgetMs) {
            return {
              success: false,
              reason: "timeout",
              error: `Yêu cầu gọi LLM bị timeout sau ${totalElapsed}ms`,
            };
          }
        }

        if (!isTimeoutError(err) && !isRetryableError(err)) {
          // Lỗi không thuộc diện retry (ví dụ 400 Bad Request) -> dừng ngay
          const status = extractHttpStatus(err);
          const rawMsg = err instanceof Error ? err.message : String(err);
          return {
            success: false,
            reason: "provider_error",
            error: redactKey(
              status ? `Gemini trả lỗi HTTP ${status}: ${rawMsg}` : `Lỗi gọi Gemini: ${rawMsg}`
            ),
          };
        }

        // Nếu là lỗi retryable nhưng đã hết lượt thử
        if (attempt > this.maxRetries) {
          break;
        }

        // Chờ một khoảng thời gian trước khi thử lại (exponential backoff nhẹ)
        const delay = this.retryDelayMs * attempt;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    // Kết thúc vòng lặp retry mà vẫn thất bại
    const status = extractHttpStatus(lastError);
    const msg = lastError instanceof Error ? lastError.message : String(lastError);

    return {
      success: false,
      reason: "provider_error",
      error: redactKey(
        status
          ? `Gemini thất bại sau ${attempt} lần thử (HTTP ${status}): ${msg}`
          : `Gemini thất bại sau ${attempt} lần thử: ${msg}`
      ),
    };
  }
}
