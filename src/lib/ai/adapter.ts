import { z } from "zod";
import { headers } from "next/headers";
import { extractClientIp } from "../http/ip";
import { CacheStore, DbCacheStore, computeCacheKey } from "./cache";
import { QuotaService, DbQuotaService, UsageStore, DbUsageStore } from "./quota";
import { LLMClient, GeminiLLMClient } from "./llm-client";

// Import các prompt chuẩn và version của chúng
import { EXTRACT_PROMPT_V1, PROMPT_VERSION as EXTRACT_VERSION_V1 } from "./prompts/extract.v1";
import { EXTRACT_PROMPT_V2, PROMPT_VERSION as EXTRACT_VERSION_V2 } from "./prompts/extract.v2";
import { COMPARE_PROMPT_V1, PROMPT_VERSION as COMPARE_VERSION_V1 } from "./prompts/compare.v1";
import { COMPARE_PROMPT_V2, PROMPT_VERSION as COMPARE_VERSION_V2 } from "./prompts/compare.v2";
import { DIGITS_PROMPT_V1, PROMPT_VERSION as DIGITS_VERSION } from "./prompts/digits.v1";
import { PACKAGE_PROMPT_V1, PROMPT_VERSION as PACKAGE_VERSION_V1 } from "./prompts/package.v1";
import { PACKAGE_PROMPT_V2, PROMPT_VERSION as PACKAGE_VERSION_V2 } from "./prompts/package.v2";
import { PERSONA_PROMPT_V1, PROMPT_VERSION as PERSONA_VERSION } from "./prompts/persona.v1";

/**
 * @file adapter.ts
 * @description ĐIỂM GỌI LLM DUY NHẤT trong toàn bộ hệ thống (W4).
 * Điều phối toàn bộ luồng: Cache -> Quota (Atomic) -> Gemini Client -> Zod Validation -> Audit Log.
 * Hỗ trợ Dependency Injection phục vụ kiểm thử đơn vị.
 */

export interface GenerateStructuredOptions<T extends z.ZodTypeAny> {
  schema: T;
  system: string;
  input: string;
  images?: Array<{ mimeType: string; dataBase64: string }>;
  cacheKey?: string;
  timeoutMs?: number;
}

export type DegradedReason =
  | "no_api_key"
  | "timeout"
  | "quota"
  | "invalid_output"
  | "provider_error";

export type LLMResponse<T> =
  | {
      success: true;
      data: T;
      cached: boolean;
      degraded: false;
    }
  | {
      success: false;
      data: null;
      error: string;
      reason?: DegradedReason;
      degraded: true;
    };

export interface PromptMetadata {
  prompt_version: string;
  taskType: string;
}

export interface PromptRegistry {
  resolve(system: string): PromptMetadata | null;
}

/**
 * PromptRegistry mặc định: Ánh xạ chính xác system prompt với version và taskType.
 * Tra cứu O(1) theo string equality; không đoán mò hay parse regex chuỗi.
 */
export class DefaultPromptRegistry implements PromptRegistry {
  private registry = new Map<string, PromptMetadata>();

  constructor() {
    this.registry.set(EXTRACT_PROMPT_V1.trim(), {
      prompt_version: EXTRACT_VERSION_V1,
      taskType: "extraction",
    });
    this.registry.set(EXTRACT_PROMPT_V2.trim(), {
      prompt_version: EXTRACT_VERSION_V2,
      taskType: "extraction",
    });
    this.registry.set(COMPARE_PROMPT_V1.trim(), {
      prompt_version: COMPARE_VERSION_V1,
      taskType: "comparison",
    });
    this.registry.set(COMPARE_PROMPT_V2.trim(), {
      prompt_version: COMPARE_VERSION_V2,
      taskType: "comparison",
    });
    this.registry.set(DIGITS_PROMPT_V1.trim(), {
      prompt_version: DIGITS_VERSION,
      taskType: "digits",
    });
    this.registry.set(PACKAGE_PROMPT_V1.trim(), {
      prompt_version: PACKAGE_VERSION_V1,
      taskType: "package",
    });
    this.registry.set(PACKAGE_PROMPT_V2.trim(), {
      prompt_version: PACKAGE_VERSION_V2,
      taskType: "package",
    });
    this.registry.set(PERSONA_PROMPT_V1.trim(), {
      prompt_version: PERSONA_VERSION,
      taskType: "persona",
    });
  }

  resolve(system: string): PromptMetadata | null {
    const trimmed = system.trim();
    return this.registry.get(trimmed) ?? null;
  }
}

export interface RequestContext {
  ip: string;
}

/**
 * Đọc địa chỉ IP thật của client qua headers() của Next.js (Task T1 / B1).
 * Ưu tiên: phần tử đầu của x-forwarded-for -> x-real-ip -> "unknown".
 * Fallback an toàn về "script" khi gọi ngoài ngữ cảnh HTTP request (script / CLI / unit test).
 */
export async function defaultGetRequestContext(): Promise<RequestContext> {
  try {
    const headerList = await headers();
    const ip = extractClientIp(headerList, "unknown");
    return { ip };
  } catch {
    return { ip: "script" };
  }
}

export interface AiAdapterDependencies {
  llmClient: LLMClient;
  cacheStore: CacheStore;
  quotaService: QuotaService;
  usageStore: UsageStore;
  getRequestContext: () => Promise<RequestContext>;
  promptRegistry: PromptRegistry;
  onUsage: (usage: UsageRecord) => void | Promise<void>;
}

export interface UsageRecord {
  model: string;
  latencyMs: number;
  attempts: number;
  cached: boolean;
  ok: boolean;
  reason?: DegradedReason;
  promptTokens?: number;
  outputTokens?: number;
}

/** Che chuỗi dài ≥ 20 ký tự trông giống API key khỏi thông điệp lỗi */
function redactKey(msg: string): string {
  return msg.replace(/[A-Za-z0-9_-]{20,}/g, "[REDACTED]");
}

/**
 * Tạo instance AI Adapter với cơ chế Dependency Injection.
 */
export function createAiAdapter(dependencies?: Partial<AiAdapterDependencies>) {
  const llmClient = dependencies?.llmClient ?? new GeminiLLMClient();
  const cacheStore = dependencies?.cacheStore ?? new DbCacheStore();
  const quotaService = dependencies?.quotaService ?? new DbQuotaService();
  const usageStore = dependencies?.usageStore ?? new DbUsageStore();
  const getRequestContext =
    dependencies?.getRequestContext ?? defaultGetRequestContext;
  const promptRegistry =
    dependencies?.promptRegistry ?? new DefaultPromptRegistry();

  async function executeStructured<T extends z.ZodTypeAny>(
    options: GenerateStructuredOptions<T>,
    onAttempt: () => void,
  ): Promise<LLMResponse<z.infer<T>>> {
    const startTime = Date.now();
    const promptMeta = promptRegistry.resolve(options.system);
    const taskType = promptMeta?.taskType ?? "unregistered";
    const promptVersion = promptMeta?.prompt_version ?? "unknown";
    const inputLength = options.input.length;
    const imageCount = options.images?.length ?? 0;

    try {
      if (!dependencies?.llmClient && (!process.env["GEMINI_API_KEY"] || !process.env["GEMINI_MODEL"])) {
        return {
          success: false, data: null, error: "Chưa cấu hình Gemini", reason: "no_api_key", degraded: true,
        };
      }
      // 1. Kiểm tra Cache (chỉ khi prompt đã được đăng ký và xác định được version)
      let cacheKey: string | null = null;
      if (promptMeta) {
        cacheKey = computeCacheKey({
          promptVersion: promptMeta.prompt_version,
          model: process.env["GEMINI_MODEL"],
          system: options.system,
          schemaId: JSON.stringify(options.schema._def),
          input: options.input,
          images: options.images,
          customKey: options.cacheKey,
        });

        const cachedRaw = await cacheStore.get(cacheKey, promptMeta.prompt_version).catch(() => null);
        if (cachedRaw !== null) {
          const parsedCached = options.schema.safeParse(cachedRaw);
          if (parsedCached.success) {
            // Cache hit: không gọi Gemini, không tiêu quota
            await usageStore.recordUsage({
              taskType,
              promptVersion,
              cached: true,
              inputLength,
              imageCount,
              durationMs: Date.now() - startTime,
              success: true,
            }).catch(() => undefined);

            return {
              success: true,
              data: parsedCached.data,
              cached: true,
              degraded: false,
            };
          }
        }
      }

      // 2. Kiểm tra Quota (Atomic: reserve & check)
      const context = await getRequestContext().catch(() => ({ ip: "script" }));
      const quotaResult = await quotaService.reserveQuota(context.ip, taskType);

      if (!quotaResult.allowed) {
        await usageStore.recordUsage({
          taskType,
          promptVersion,
          cached: false,
          inputLength,
          imageCount,
          durationMs: Date.now() - startTime,
          success: false,
        }).catch(() => undefined);

        return {
          success: false,
          data: null,
          error: quotaResult.error ?? "Vượt quá hạn mức gọi AI hoặc lỗi kiểm tra hạn mức",
          reason: "quota",
          degraded: true,
        };
      }

      // 3. Gọi LLM Client
      onAttempt();
      let llmResult = await llmClient.generate({
        system: options.system,
        input: options.input,
        images: options.images,
        timeoutMs: options.timeoutMs,
      });

      if (!llmResult.success) {
        await usageStore.recordUsage({
          taskType,
          promptVersion,
          cached: false,
          inputLength,
          imageCount,
          durationMs: Date.now() - startTime,
          success: false,
        }).catch(() => undefined);

        return {
          success: false,
          data: null,
          error: llmResult.error,
          reason: llmResult.reason,
          degraded: true,
        };
      }

      // Thử sửa một lần nếu JSON hoặc schema sai. Không bao giờ trả dữ liệu chưa qua Zod.
      const parseResponse = (rawText: string) => {
        const jsonText = rawText.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
        try {
          return options.schema.safeParse(JSON.parse(jsonText) as unknown);
        } catch {
          return null;
        }
      };
      let validated = parseResponse(llmResult.rawText);
      if (!validated?.success) {
        onAttempt();
        const retry = await llmClient.generate({
          system: options.system,
          input: options.input,
          images: options.images,
          timeoutMs: options.timeoutMs,
        });
        if (retry.success) {
          llmResult = retry;
          validated = parseResponse(retry.rawText);
        }
      }
      if (!validated?.success) {
        await usageStore.recordUsage({
          taskType,
          promptVersion,
          cached: false,
          inputLength,
          imageCount,
          durationMs: Date.now() - startTime,
          success: false,
        }).catch(() => undefined);

        return {
          success: false,
          data: null,
          error: "Đầu ra JSON không khớp schema quy định",
          reason: "invalid_output",
          degraded: true,
        };
      }

      // 6. Lưu Cache (chỉ khi có version hợp lệ từ PromptRegistry)
      if (promptMeta && cacheKey) {
        await cacheStore.set(cacheKey, promptMeta.prompt_version, validated.data).catch(() => undefined);
      }

      // 7. Ghi nhận Usage Audit thành công
      await usageStore.recordUsage({
        taskType,
        promptVersion,
        cached: false,
        inputLength,
        imageCount,
        durationMs: Date.now() - startTime,
        success: true,
      }).catch(() => undefined);

      return {
        success: true,
        data: validated.data,
        cached: false,
        degraded: false,
      };
    } catch (unhandledErr) {
      // Tuyệt đối không throw ra ngoài adapter
      const rawMsg = unhandledErr instanceof Error ? unhandledErr.message : String(unhandledErr);
      return {
        success: false,
        data: null,
        error: redactKey(`Lỗi ngoài dự kiến trong AI Adapter: ${rawMsg}`),
        reason: "provider_error",
        degraded: true,
      };
    }
  }

  return {
    generateStructured: async <T extends z.ZodTypeAny>(options: GenerateStructuredOptions<T>) => {
      const started = Date.now();
      let attempts = 0;
      const result = await executeStructured(options, () => { attempts++; });
      try {
        await dependencies?.onUsage?.({
          model: process.env["GEMINI_MODEL"] ?? "unknown",
          latencyMs: Date.now() - started,
          attempts,
          cached: result.success ? result.cached : false,
          ok: result.success,
          reason: result.success ? undefined : result.reason,
        });
      } catch {
        // Ghi usage lỗi không được làm hỏng kết quả LLM.
      }
      return result;
    },
  };
}

// Instance mặc định dùng cho toàn ứng dụng
const defaultAdapter = createAiAdapter();

/**
 * Điểm gọi LLM duy nhất trong toàn bộ hệ thống.
 * Giữ nguyên chữ ký public: generateStructured(options).
 */
export async function generateStructured<T extends z.ZodTypeAny>(
  options: GenerateStructuredOptions<T>,
): Promise<LLMResponse<z.infer<T>>> {
  return await defaultAdapter.generateStructured(options);
}
