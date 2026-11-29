import { createHash } from "node:crypto";
import {
  incrementAndCheckRateLimit,
  logAiUsageEvent,
} from "../db/queries/aiCache";

/**
 * @file quota.ts
 * @description Quản lý hạn mức (atomic quota) và ghi kiểm toán sử dụng (usage audit) cho AI Adapter.
 */

export interface QuotaCheckResult {
  allowed: boolean;
  reason?: "quota_exceeded" | "db_error";
  error?: string;
  currentCount?: number;
}

export interface QuotaService {
  reserveQuota(ip: string, taskType: string): Promise<QuotaCheckResult>;
}

export interface UsageRecordParams {
  taskType: string;
  promptVersion: string;
  cached: boolean;
  inputLength: number;
  imageCount: number;
  durationMs: number;
  success: boolean;
  modelName?: string;
  errorKind?: string;
  httpStatus?: number;
}

export interface UsageStore {
  recordUsage(params: UsageRecordParams): Promise<void>;
}

/**
 * Băm IP kết hợp với taskType để không lưu IP thô vào DB.
 */
export function hashIpAndTask(ip: string, taskType: string): string {
  const hasher = createHash("sha256");
  hasher.update(`quota:${ip}:${taskType}`);
  return hasher.digest("hex").slice(0, 32);
}

/**
 * Tính thời điểm bắt đầu cửa sổ 1 giờ tròn (UTC).
 */
export function getHourlyWindowStart(date: Date = new Date()): Date {
  const ms = date.getTime();
  const hourMs = 3600000;
  return new Date(Math.floor(ms / hourMs) * hourMs);
}

/**
 * Lấy giới hạn số lượng gọi mỗi giờ từ biến môi trường RATE_LIMIT_PER_HOUR.
 * Mặc định là 20 theo hợp đồng chung.
 */
export function getRateLimitPerHour(): number {
  const raw = process.env["RATE_LIMIT_PER_HOUR"];
  if (!raw) return 20;
  const parsed = parseInt(raw, 10);
  return Number.isNaN(parsed) || parsed <= 0 ? 20 : parsed;
}

/**
 * QuotaService mặc định kết nối DB với cơ chế Fail-Closed:
 * Nếu DB gặp sự cố, KHÔNG được giả định còn quota mà phải từ chối gọi LLM để bảo vệ hệ thống.
 */
export class DbQuotaService implements QuotaService {
  private limitPerHour: number;

  constructor(limitPerHour?: number) {
    this.limitPerHour = limitPerHour ?? getRateLimitPerHour();
  }

  async reserveQuota(ip: string, taskType: string): Promise<QuotaCheckResult> {
    const key = hashIpAndTask(ip, taskType);
    const windowStart = getHourlyWindowStart();

    try {
      const result = await incrementAndCheckRateLimit(
        key,
        windowStart,
        this.limitPerHour,
      );

      if (!result.allowed) {
        return {
          allowed: false,
          reason: "quota_exceeded",
          error: `Đã vượt quá hạn mức ${this.limitPerHour} lượt gọi AI/giờ.`,
          currentCount: result.count,
        };
      }

      return {
        allowed: true,
        currentCount: result.count,
      };
    } catch (err) {
      // Fail-closed: Nếu DB lỗi, từ chối gọi Gemini
      const message =
        err instanceof Error ? err.message : "Database connection failed";
      return {
        allowed: false,
        reason: "db_error",
        error: `Không thể kiểm tra hạn mức AI do lỗi hệ thống: ${message}`,
      };
    }
  }
}

/**
 * UsageStore mặc định lưu log vào bảng audit_events.
 * Lỗi ghi audit được bọc lại an toàn để không làm hỏng kết quả gọi LLM đã thành công.
 */
export class DbUsageStore implements UsageStore {
  async recordUsage(params: UsageRecordParams): Promise<void> {
    try {
      await logAiUsageEvent(
        {
          task_type: params.taskType,
          prompt_version: params.promptVersion,
          cached: params.cached,
          input_length: params.inputLength,
          image_count: params.imageCount,
          duration_ms: params.durationMs,
          success: params.success,
          ...(params.modelName ? { model_name: params.modelName } : {}),
          ...(params.errorKind ? { error_kind: params.errorKind } : {}),
          ...(params.httpStatus !== undefined ? { http_status: params.httpStatus } : {}),
        },
        params.taskType,
      );
    } catch {
      // Ghi audit lỗi không làm gián đoạn response của người dùng
    }
  }
}
