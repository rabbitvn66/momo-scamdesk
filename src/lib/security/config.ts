import type { SecurityAlertSeverity } from "@/lib/db/schema";

export const SECURITY_EVENT_CODES = [
  "sec_login_failed",
  "sec_login_throttled",
  "sec_rate_limited",
  "sec_upload_rejected",
  "sec_injection_suspected",
  "sec_unauthorized_access",
  "sec_indicator_probe",
] as const;

export type SecurityEventCode = (typeof SECURITY_EVENT_CODES)[number];

export interface SecurityRuleDefinition {
  rule_code: string;
  label_vi: string;
  source_codes: readonly SecurityEventCode[];
  window_minutes: number;
  threshold: number;
  count_distinct_target?: boolean;
  resolveSeverity: (stats: {
    eventCount: number;
    distinctTargets: number;
    countsByCode: Record<string, number>;
  }) => SecurityAlertSeverity;
}

export const SECURITY_RULES_V1 = {
  config_version: "security_rules_v1",
  illustrative: true as const,
  max_events_per_10m_per_ip_code: 50,
  rules: [
    {
      rule_code: "login_brute_force",
      label_vi: "Nghi ngờ dò mật khẩu đăng nhập",
      source_codes: ["sec_login_failed", "sec_login_throttled"],
      window_minutes: 10,
      threshold: 5,
      resolveSeverity: ({ eventCount, countsByCode }) =>
        eventCount >= 8 || (countsByCode.sec_login_throttled ?? 0) > 0
          ? "high"
          : "medium",
    },
    {
      rule_code: "rate_limit_abuse",
      label_vi: "Vượt giới hạn tần suất gọi API nhiều lần",
      source_codes: ["sec_rate_limited"],
      window_minutes: 10,
      threshold: 10,
      resolveSeverity: () => "medium",
    },
    {
      rule_code: "injection_attempts",
      label_vi: "Nghi ngờ thử nghiệm prompt injection",
      source_codes: ["sec_injection_suspected"],
      window_minutes: 30,
      threshold: 2,
      resolveSeverity: ({ eventCount }) => (eventCount >= 5 ? "high" : "medium"),
    },
    {
      rule_code: "upload_abuse",
      label_vi: "Tải lên tệp bị từ chối liên tiếp",
      source_codes: ["sec_upload_rejected"],
      window_minutes: 10,
      threshold: 3,
      resolveSeverity: ({ eventCount }) => (eventCount >= 8 ? "medium" : "low"),
    },
    {
      rule_code: "unauthorized_probe",
      label_vi: "Truy cập trái phép API nội bộ nhiều lần",
      source_codes: ["sec_unauthorized_access"],
      window_minutes: 10,
      threshold: 5,
      resolveSeverity: () => "medium",
    },
    {
      rule_code: "indicator_probe",
      label_vi: "Nghi ngờ dò quét danh sách chỉ báo",
      source_codes: ["sec_indicator_probe"],
      window_minutes: 10,
      threshold: 8,
      count_distinct_target: true,
      resolveSeverity: () => "medium",
    },
  ] satisfies readonly SecurityRuleDefinition[],
} as const;
