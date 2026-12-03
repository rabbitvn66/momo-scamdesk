import { createHash } from "node:crypto";
import { generateStructured, type LLMResponse } from "./adapter";
import {
  LinkCandidateComparisonSchema,
  LinkCandidateComparison,
} from "./schemas/link-candidate";
import { COMPARE_PROMPT_V2 } from "./prompts/compare.v2";
import { TacticProfile } from "./schemas/tactic-profile";

/**
 * @file compare.ts
 * @description LLM đánh giá 4 trường tự do giữa 2 ca để so khớp chiến thuật (W7, Task T1 / B3, B5).
 * Mỗi cặp ca chỉ gọi tối đa 1 lần, kết quả được cache đối xứng.
 */

export interface FreeTextFields {
  scenario_steps: unknown;
  distinctive_markers: unknown;
  url_pattern: unknown;
  impersonated_organization: unknown;
}

/**
 * Trích xuất đúng 4 trường tự do từ một Tactic Profile để đưa vào so sánh.
 */
export function extractFreeTextFields(profile: TacticProfile): FreeTextFields {
  return {
    scenario_steps: profile.scenario_steps,
    distinctive_markers: profile.distinctive_markers,
    url_pattern: profile.url_pattern,
    impersonated_organization: profile.impersonated_organization,
  };
}

/**
 * Hàm tuần tự hóa JSON chuẩn hóa với các key được sắp xếp ổn định.
 */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalStringify).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  const sortedKeys = Object.keys(obj).sort();
  const pairs = sortedKeys.map(
    (k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`
  );
  return "{" + pairs.join(",") + "}";
}

/**
 * Tính cache key đối xứng bằng sha256 của JSON chuẩn hóa (sắp xếp key)
 * của CHỈ 4 trường tự do giữa 2 profile, sắp theo thứ tự từ điển (Task T1 / B5).
 * Đảm bảo: (A, B) và (B, A) luôn cho cùng 1 key; đổi 1 ký tự -> key khác.
 */
export function computeSymmetricComparisonCacheKey(
  itemA: FreeTextFields | TacticProfile,
  itemB: FreeTextFields | TacticProfile
): string {
  const normA = "scenario_family" in itemA ? extractFreeTextFields(itemA as TacticProfile) : itemA;
  const normB = "scenario_family" in itemB ? extractFreeTextFields(itemB as TacticProfile) : itemB;

  const jsonA = canonicalStringify(normA);
  const jsonB = canonicalStringify(normB);

  const [first, second] = jsonA.localeCompare(jsonB) <= 0 ? [jsonA, jsonB] : [jsonB, jsonA];

  const hasher = createHash("sha256");
  hasher.update(`${first}|${second}`);
  return `compare_${hasher.digest("hex")}`;
}

/**
 * So sánh 4 trường tự do giữa hai hồ sơ ca.
 * Chỉ gửi 4 trường tự do vào input của mô hình, không gửi toàn bộ profile.
 */
export async function compareFreeTextFields(
  profileA: TacticProfile,
  profileB: TacticProfile,
  options?: { auditScope: "security_drill"; cacheKey: string; timeoutMs?: number;
    onResponse?: (response: LLMResponse<LinkCandidateComparison>) => void }
): Promise<LinkCandidateComparison | null> {
  const freeA = extractFreeTextFields(profileA);
  const freeB = extractFreeTextFields(profileB);

  const input = JSON.stringify({ case_a: freeA, case_b: freeB });
  const cacheKey = computeSymmetricComparisonCacheKey(freeA, freeB);

  const result = await generateStructured({
    schema: LinkCandidateComparisonSchema,
    system: COMPARE_PROMPT_V2,
    input,
    cacheKey: options ? `${options.cacheKey}:${cacheKey}` : cacheKey,
    auditScope: options?.auditScope,
    timeoutMs: options?.timeoutMs,
  });
  options?.onResponse?.(result);

  return result.success ? result.data : null;
}
