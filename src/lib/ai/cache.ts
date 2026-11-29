import { createHash } from "node:crypto";
import { getAiCacheEntry, setAiCacheEntry } from "../db/queries/aiCache";

/**
 * @file cache.ts
 * @description Quản lý cache cho LLM Adapter: băm SHA-256 an toàn và giao diện CacheStore.
 */

export interface CacheStore {
  get(key: string, promptVersion: string): Promise<unknown | null>;
  set(key: string, promptVersion: string, data: unknown): Promise<void>;
}

export interface CacheKeyParams {
  promptVersion: string;
  model?: string;
  system?: string;
  schemaId?: string;
  input: string;
  images?: Array<{ mimeType: string; dataBase64: string }>;
  customKey?: string;
}

/**
 * Tạo cache key SHA-256 duy nhất từ prompt_version, input, và danh sách ảnh.
 * Tuyệt đối không lưu plaintext vào key.
 */
export function computeCacheKey(params: CacheKeyParams): string {
  const hasher = createHash("sha256");

  hasher.update(`v:${params.promptVersion}\n`);
  hasher.update(`model:${params.model ?? ""}\n`);
  hasher.update(`system:${params.system ?? ""}\n`);
  hasher.update(`schema:${params.schemaId ?? ""}\n`);

  if (params.customKey) {
    hasher.update(`custom:${params.customKey}\n`);
  }

  hasher.update(`input:${params.input}\n`);

  if (params.images && params.images.length > 0) {
    for (let i = 0; i < params.images.length; i++) {
      const img = params.images[i]!;
      hasher.update(`img_${i}:${img.mimeType}:${img.dataBase64}\n`);
    }
  }

  return hasher.digest("hex");
}

/**
 * Triển khai CacheStore mặc định kết nối với DB qua ai_cache.
 * Bắt lỗi DB và coi như cache miss để hệ thống không bị crash nếu DB gặp sự cố.
 */
export class DbCacheStore implements CacheStore {
  async get(key: string, promptVersion: string): Promise<unknown | null> {
    try {
      return await getAiCacheEntry(key, promptVersion);
    } catch {
      // Lỗi DB khi đọc cache -> coi như cache miss, cho phép tiếp tục
      return null;
    }
  }

  async set(key: string, promptVersion: string, data: unknown): Promise<void> {
    try {
      await setAiCacheEntry(key, promptVersion, data);
    } catch {
      // Lỗi DB khi ghi cache -> bỏ qua để không ảnh hưởng kết quả LLM
    }
  }
}
