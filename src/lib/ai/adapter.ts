import { z } from "zod";
import { headers } from "next/headers";
import { extractClientIp } from "../http/ip";
import { CacheStore, DbCacheStore, computeCacheKey } from "./cache";
import { QuotaService, DbQuotaService, UsageStore, DbUsageStore } from "./quota";
import { LLMClient, GeminiLLMClient } from "./llm-client";

// Import các prompt chuẩn và version của chúng
import { EXTRACT_PROMPT_V1, PROMPT_VERSION as EXTRACT_VERSION_V1 } from "./prompts/extract.v1";
import { EXTRACT_PROMPT_V2, PROMPT_VERSION as EXTRACT_VERSION_V2 } from "./prompts/extract.v2";
import { EXTRACT_PROMPT_V3, PROMPT_VERSION as EXTRACT_VERSION_V3 } from "./prompts/extract.v3";
import { COMPARE_PROMPT_V1, PROMPT_VERSION as COMPARE_VERSION_V1 } from "./prompts/compare.v1";
import { COMPARE_PROMPT_V2, PROMPT_VERSION as COMPARE_VERSION_V2 } from "./prompts/compare.v2";
import { DIGITS_PROMPT_V1, PROMPT_VERSION as DIGITS_VERSION } from "./prompts/digits.v1";
import { PACKAGE_PROMPT_V1, PROMPT_VERSION as PACKAGE_VERSION_V1 } from "./prompts/package.v1";
import { PACKAGE_PROMPT_V2, PROMPT_VERSION as PACKAGE_VERSION_V2 } from "./prompts/package.v2";
import { PERSONA_PROMPT_V1, PROMPT_VERSION as PERSONA_VERSION } from "./prompts/persona.v1";
import { PRECHECK_SYSTEM_PROMPT, PRECHECK_PROMPT_VERSION } from "./prompts/precheck.v1";
import { PRECHECK_SYSTEM_PROMPT_V2, PRECHECK_PROMPT_VERSION_V2 } from "./prompts/precheck.v2";
import { SECURITY_SYSTEM_PROMPT, SECURITY_PROMPT_VERSION } from "./prompts/security.v1";
import { ADVISORY_SYSTEM_PROMPT, ADVISORY_PROMPT_VERSION } from "./prompts/advisory.v1";
import { TRAINING_FEEDBACK_PROMPT_V1, PROMPT_VERSION as TRAINING_FEEDBACK_VERSION } from "./prompts/training-feedback.v1";
import { RED_HELPDESK_PROMPT_V1, PROMPT_VERSION as RED_HELPDESK_VERSION } from "./prompts/red-helpdesk.v1";
import { RED_BATCH_PROMPT, PROMPT_VERSION as RED_BATCH_VERSION } from "./prompts/red-batch.v1";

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
  /** Internal-only usage/cache namespace; never supplied by an HTTP client. Quota stays on the original task. */
  auditScope?: "security_drill";
}

export type LLMResponseReason =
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
    reason?: LLMResponseReason;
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
    this.registry.set(EXTRACT_PROMPT_V3.trim(), {
      prompt_version: EXTRACT_VERSION_V3,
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
    this.registry.set(PRECHECK_SYSTEM_PROMPT.trim(), {
      prompt_version: PRECHECK_PROMPT_VERSION,
      taskType: "precheck",
    });
    this.registry.set(PRECHECK_SYSTEM_PROMPT_V2.trim(), {
      prompt_version: PRECHECK_PROMPT_VERSION_V2,
      taskType: "precheck",
    });
    this.registry.set(SECURITY_SYSTEM_PROMPT.trim(), {
      prompt_version: SECURITY_PROMPT_VERSION,
      taskType: "security_triage",
    });
    this.registry.set(ADVISORY_SYSTEM_PROMPT.trim(), {
      prompt_version: ADVISORY_PROMPT_VERSION,
      taskType: "advisory_draft",
    });
    this.registry.set(TRAINING_FEEDBACK_PROMPT_V1.trim(), {
      prompt_version: TRAINING_FEEDBACK_VERSION,
      taskType: "training_feedback",
    });
    this.registry.set(RED_HELPDESK_PROMPT_V1.trim(), {
      prompt_version: RED_HELPDESK_VERSION,
      taskType: "drill_red_generation",
    });
    this.registry.set(RED_BATCH_PROMPT.trim(), { prompt_version: RED_BATCH_VERSION, taskType: "drill_red_generation" });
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
  ): Promise<LLMResponse<z.infer<T>>> {
    const startTime = Date.now();
    const promptMeta = promptRegistry.resolve(options.system);
    const taskType = promptMeta?.taskType ?? "unregistered";
    const promptVersion = promptMeta?.prompt_version ?? "unknown";
    const inputLength = options.input.length;
    const imageCount = options.images?.length ?? 0;
    const modelName = process.env["GEMINI_MODEL"];
    let failure: { errorKind?: string; httpStatus?: number } = {};
    const logUsage = (p: Parameters<typeof usageStore.recordUsage>[0]) =>
      usageStore.recordUsage({ ...p, taskType: options.auditScope === "security_drill" ? `drill_blue_${p.taskType}` : p.taskType,
        modelName: p.cached ? undefined : modelName, ...failure });

    try {
      // 1. Kiểm tra Cache (chỉ khi prompt đã được đăng ký và xác định được version)
      let cacheKey: string | null = null;
      if (promptMeta) {
        cacheKey = computeCacheKey({
          promptVersion: promptMeta.prompt_version,
          input: options.input,
          images: options.images,
          customKey: options.auditScope === "security_drill" ? `security-drill:${options.cacheKey ?? ""}` : options.cacheKey,
        });

        const cachedRaw = await cacheStore.get(cacheKey, promptMeta.prompt_version);
        if (cachedRaw !== null) {
          const parsedCached = options.schema.safeParse(cachedRaw);
          if (parsedCached.success) {
            // Cache hit: không gọi Gemini, không tiêu quota
            await logUsage({
              taskType,
              promptVersion,
              cached: true,
              inputLength,
              imageCount,
              durationMs: Date.now() - startTime,
              success: true,
            });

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
        failure = { errorKind: "quota" };
        await logUsage({
          taskType,
          promptVersion,
          cached: false,
          inputLength,
          imageCount,
          durationMs: Date.now() - startTime,
          success: false,
        });

        return {
          success: false,
          data: null,
          error: quotaResult.error ?? "Vượt quá hạn mức gọi AI hoặc lỗi kiểm tra hạn mức",
          reason: "quota",
          degraded: true,
        };
      }

      // 3. Gọi LLM Client
      const llmResult = await llmClient.generate({
        system: options.system,
        input: options.input,
        images: options.images,
        timeoutMs: options.timeoutMs,
      });

      if (!llmResult.success) {
        failure = {
          errorKind: llmResult.httpStatus === 429 ? "rate_limited" : llmResult.reason,
          httpStatus: llmResult.httpStatus,
        };
        await logUsage({
          taskType,
          promptVersion,
          cached: false,
          inputLength,
          imageCount,
          durationMs: Date.now() - startTime,
          success: false,
        });

        return {
          success: false,
          data: null,
          error: llmResult.error,
          reason: llmResult.reason,
          degraded: true,
        };
      }

      // 4. Parse JSON
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(llmResult.rawText);
      } catch (parseErr) {
        failure = { errorKind: "invalid_output" };
        await logUsage({
          taskType,
          promptVersion,
          cached: false,
          inputLength,
          imageCount,
          durationMs: Date.now() - startTime,
          success: false,
        });

        const errMsg = parseErr instanceof Error ? parseErr.message : "Invalid JSON";
        return {
          success: false,
          data: null,
          error: `Đầu ra của mô hình không thể chuyển đổi thành JSON: ${errMsg}`,
          reason: "invalid_output",
          degraded: true,
        };
      }

      // 5. Validate Zod Schema
      const validated = options.schema.safeParse(parsedJson);
      if (!validated.success) {
        failure = { errorKind: "invalid_output" };
        await logUsage({
          taskType,
          promptVersion,
          cached: false,
          inputLength,
          imageCount,
          durationMs: Date.now() - startTime,
          success: false,
        });

        return {
          success: false,
          data: null,
          error: `Dữ liệu không khớp schema quy định: ${validated.error.message}`,
          reason: "invalid_output",
          degraded: true,
        };
      }

      // 6. Lưu Cache (chỉ khi có version hợp lệ từ PromptRegistry)
      if (promptMeta && cacheKey) {
        await cacheStore.set(cacheKey, promptMeta.prompt_version, validated.data);
      }

      // 7. Ghi nhận Usage Audit thành công
      await logUsage({
        taskType,
        promptVersion,
        cached: false,
        inputLength,
        imageCount,
        durationMs: Date.now() - startTime,
        success: true,
      });

      return {
        success: true,
        data: validated.data,
        cached: false,
        degraded: false,
      };
    } catch (unhandledErr) {
      // Tuyệt đối không throw ra ngoài adapter
      failure = { errorKind: "provider_error" };
      try {
        await logUsage({
          taskType,
          promptVersion,
          cached: false,
          inputLength,
          imageCount,
          durationMs: Date.now() - startTime,
          success: false,
        });
      } catch {
        // ghi audit lỗi không được làm hỏng kết quả trả về
      }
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
    generateStructured: executeStructured,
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
