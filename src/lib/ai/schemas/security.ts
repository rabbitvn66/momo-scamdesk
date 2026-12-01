import { z } from "zod";

export const SECURITY_LIKELY_CAUSES = [
  "automated_guessing",
  "misconfigured_client",
  "scanning_or_probing",
  "unknown",
] as const;

export const SECURITY_SUGGESTED_CHECK_SLUGS = [
  "review_audit_log",
  "verify_rate_limit",
  "check_ai_quota",
  "rotate_demo_password",
  "monitor_next_window",
] as const;

export const SecurityTriageOutputSchema = z.object({
  summary_vi: z.string().max(300),
  likely_cause: z.enum(SECURITY_LIKELY_CAUSES),
  suggested_checks: z.array(z.string()).max(4).default([]),
});

export type SecurityTriageOutput = z.infer<typeof SecurityTriageOutputSchema>;
