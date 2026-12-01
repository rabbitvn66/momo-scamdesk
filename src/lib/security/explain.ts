import { generateStructured, type LLMResponse } from "@/lib/ai/adapter";
import {
  SECURITY_PROMPT_VERSION,
  SECURITY_SYSTEM_PROMPT,
} from "@/lib/ai/prompts/security.v1";
import {
  SECURITY_SUGGESTED_CHECK_SLUGS,
  SecurityTriageOutputSchema,
  type SecurityTriageOutput,
} from "@/lib/ai/schemas/security";
import type { SecurityAlertRow } from "@/lib/db/queries/securityAlerts";

const ALLOWED_CHECK_SLUGS = new Set<string>(SECURITY_SUGGESTED_CHECK_SLUGS);

export const SUGGESTED_CHECK_LABELS: Record<string, string> = {
  review_audit_log: "Xem lại sự kiện liên quan trong Nhật ký kiểm toán.",
  verify_rate_limit: "Kiểm tra cấu hình giới hạn tần suất (rate limit).",
  check_ai_quota: "Kiểm tra mức sử dụng hạn mức AI.",
  rotate_demo_password: "Cân nhắc đổi mật khẩu tài khoản demo.",
  monitor_next_window: "Theo dõi thêm ở cửa sổ thời gian kế tiếp.",
};

const FORBIDDEN_NOTE_PATTERNS: readonly RegExp[] = [
  /https?:\/\/|www\.|\.com\b|\.vn\b|\.org\b|\.net\b/i,
  /\b(0\d{8,10}|1900\d{4,6}|1800\d{4,6}|\+84\d{8,10})\b/,
  /(?:công an|bộ công an|viện kiểm sát|tòa án|cục an ninh)/i,
  /(?:iptables|ufw|firewall-cmd|chmod|sudo|curl\s)/i,
  /(?:chặn được|ngăn được|đã chặn hoàn toàn|thu hồi tiền)/i,
];

export function isSecurityNoteSafe(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 300) return false;
  return !FORBIDDEN_NOTE_PATTERNS.some((re) => re.test(trimmed));
}

export function buildDeterministicSecurityNote(alert: {
  rule_code: string;
  severity: string;
  event_count: number;
}): string {
  return `Cảnh báo ${alert.rule_code} mức ${alert.severity} ghi nhận ${alert.event_count} sự kiện trong cửa sổ theo dõi. Vui lòng đối chiếu Nhật ký kiểm toán và kiểm tra cấu hình liên quan.`;
}

export interface StoredSecurityAiNote {
  summary_vi: string;
  likely_cause: SecurityTriageOutput["likely_cause"];
  suggested_checks: string[];
  prompt_version: string;
  degraded: boolean;
  generated_at: string;
}

export type GenerateSecurityNoteFn = (params: {
  system: string;
  input: string;
  schema: typeof SecurityTriageOutputSchema;
}) => Promise<LLMResponse<SecurityTriageOutput>>;

export async function generateSecurityTriageNote(
  alert: Pick<
    SecurityAlertRow,
    "rule_code" | "severity" | "event_count" | "summary_stats"
  >,
  options?: { generateFn?: GenerateSecurityNoteFn }
): Promise<StoredSecurityAiNote> {
  const stats =
    alert.summary_stats && typeof alert.summary_stats === "object"
      ? (alert.summary_stats as Record<string, unknown>)
      : {};

  // TUYỆT ĐỐI không đưa subject_key (ip) hay bất kỳ chuỗi người dùng nào vào prompt
  const safeInput = [
    `rule_code: ${alert.rule_code}`,
    `severity: ${alert.severity}`,
    `event_count: ${alert.event_count}`,
    `window_minutes: ${String(stats.window_minutes ?? "unknown")}`,
    `distinct_targets: ${String(stats.distinct_targets ?? 0)}`,
    `source_types_count: ${
      stats.counts_by_code && typeof stats.counts_by_code === "object"
        ? Object.keys(stats.counts_by_code as Record<string, unknown>).length
        : 1
    }`,
  ].join("\n");

  const runGenerate =
    options?.generateFn ??
    ((params: {
      system: string;
      input: string;
      schema: typeof SecurityTriageOutputSchema;
    }) =>
      generateStructured<typeof SecurityTriageOutputSchema>({
        system: params.system,
        input: params.input,
        schema: params.schema,
      }));

  const llmRes = await runGenerate({
    system: SECURITY_SYSTEM_PROMPT,
    input: safeInput,
    schema: SecurityTriageOutputSchema,
  });

  const nowIso = new Date().toISOString();

  if (!llmRes.success) {
    return {
      summary_vi: buildDeterministicSecurityNote(alert),
      likely_cause: "unknown",
      suggested_checks: ["review_audit_log", "verify_rate_limit"],
      prompt_version: SECURITY_PROMPT_VERSION,
      degraded: true,
      generated_at: nowIso,
    };
  }

  const validChecks = Array.from(
    new Set(llmRes.data.suggested_checks.filter((s) => ALLOWED_CHECK_SLUGS.has(s)))
  ).slice(0, 4);

  const summary_vi = isSecurityNoteSafe(llmRes.data.summary_vi)
    ? llmRes.data.summary_vi.trim()
    : buildDeterministicSecurityNote(alert);

  return {
    summary_vi,
    likely_cause: llmRes.data.likely_cause,
    suggested_checks:
      validChecks.length > 0 ? validChecks : ["review_audit_log"],
    prompt_version: SECURITY_PROMPT_VERSION,
    degraded: false,
    generated_at: nowIso,
  };
}
