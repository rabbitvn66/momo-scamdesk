import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { PRECHECK_CONFIG_V1 } from "./config";
import { buildFriction, levelFromScore, maxRiskLevel } from "./score";
import type { PrecheckExplainResult } from "./explain";
import type { PrecheckInput, PrecheckResult } from "./types";
import { PRECHECK_EXTRA_SIGNAL_SLUGS } from "@/lib/ai/schemas/precheck";

const TTL_MS = 15 * 60 * 1000;
const RiskLevelSchema = z.enum(["low", "medium", "high"]);
const SignalSchema = z.object({
  code: z.string().min(1).max(80),
  points: z.number().int().nonnegative().max(1000),
  reason_vi: z.string().max(300),
}).strict();
const AssessmentSchema = z.object({
  version: z.literal(1),
  input_hash: z.string().regex(/^[a-f0-9]{64}$/),
  config_version: z.string(),
  issued_at: z.number().int().nonnegative(),
  expires_at: z.number().int().nonnegative(),
  rule_level: RiskLevelSchema,
  rule_score: z.number().int().nonnegative().max(1000),
  level: RiskLevelSchema,
  score: z.number().int().nonnegative().max(1000),
  signals: z.array(SignalSchema).max(40),
  ai_signal_codes: z.array(z.enum(PRECHECK_EXTRA_SIGNAL_SLUGS)).max(3),
  intel_available: z.boolean(),
}).strict();

export class AssessmentError extends Error {}

const hashInput = (input: PrecheckInput) => createHash("sha256").update(JSON.stringify(input)).digest("hex");
const signature = (encoded: string, secret: string) =>
  createHmac("sha256", secret).update(`precheck-assessment:v1:${encoded}`).digest();

/** Signed capability for the exact parsed input and the final server result. */
export function issueAssessment(input: PrecheckInput, rule: PrecheckResult, result: PrecheckExplainResult,
  secret: string, now = Date.now()): string {
  const payload = AssessmentSchema.parse({
    version: 1, input_hash: hashInput(input), config_version: rule.config_version,
    issued_at: now, expires_at: now + TTL_MS,
    rule_level: rule.level, rule_score: rule.score,
    level: result.level, score: result.score, signals: result.signals,
    ai_signal_codes: result.signals.slice(rule.signals.length).map(signal => signal.code),
    intel_available: result.intel_available,
  });
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${signature(encoded, secret).toString("base64url")}`;
}

/** Called for new referrals after the idempotency lookup; it never calls Gemini. */
export function verifyAssessment(input: PrecheckInput, token: string, secret: string,
  now = Date.now()): PrecheckResult {
  if (token.length > 16_384) throw new AssessmentError("Kết quả kiểm tra không hợp lệ. Vui lòng kiểm tra lại.");
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw new AssessmentError("Kết quả kiểm tra không hợp lệ. Vui lòng kiểm tra lại.");
  const expected = signature(parts[0], secret);
  const provided = Buffer.from(parts[1], "base64url");
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    throw new AssessmentError("Kết quả kiểm tra không hợp lệ. Vui lòng kiểm tra lại.");
  }
  let decoded: unknown;
  try { decoded = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")); }
  catch { throw new AssessmentError("Kết quả kiểm tra không hợp lệ. Vui lòng kiểm tra lại."); }
  const parsed = AssessmentSchema.safeParse(decoded);
  if (!parsed.success) throw new AssessmentError("Kết quả kiểm tra không hợp lệ. Vui lòng kiểm tra lại.");
  const value = parsed.data;
  if (value.input_hash !== hashInput(input) || value.config_version !== PRECHECK_CONFIG_V1.config_version) {
    throw new AssessmentError("Thông tin hoặc phiên bản quy tắc đã thay đổi. Vui lòng kiểm tra lại.");
  }
  if (value.issued_at > now || value.expires_at !== value.issued_at + TTL_MS || now >= value.expires_at) {
    throw new AssessmentError("Kết quả kiểm tra đã hết hạn. Vui lòng kiểm tra lại.");
  }
  const ai = value.ai_signal_codes;
  const suffix = value.signals.slice(-ai.length || value.signals.length);
  if (new Set(ai).size !== ai.length || ai.some((code, index) => suffix[index]?.code !== code || suffix[index]?.points !== 5) ||
      value.score !== value.rule_score + ai.length * 5 ||
      value.level !== maxRiskLevel(value.rule_level, levelFromScore(value.score))) {
    throw new AssessmentError("Kết quả kiểm tra không hợp lệ. Vui lòng kiểm tra lại.");
  }
  return {
    level: value.level, score: value.score, signals: value.signals,
    config_version: value.config_version, illustrative: true,
    intel_available: value.intel_available, friction: buildFriction(value.level),
  };
}
