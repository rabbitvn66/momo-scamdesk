import { and, gte, inArray, or, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { auditEvents } from "@/lib/db/schema";
import { upsertSecurityAlert } from "@/lib/db/queries/securityAlerts";
import {
  SECURITY_RULES_V1,
  type SecurityEventCode,
  type SecurityRuleDefinition,
} from "./config";

export function computeBucket(now: Date, windowMinutes: number): number {
  const windowMs = windowMinutes * 60 * 1000;
  return Math.floor(now.getTime() / windowMs);
}

export function computeDedupeKey(
  ruleCode: string,
  ip12: string,
  bucket: number
): string {
  return `${ruleCode}:${ip12}:${bucket}`;
}

export function evaluateRuleThreshold(
  rule: SecurityRuleDefinition,
  stats: {
    eventCount: number;
    distinctTargets: number;
    countsByCode: Record<string, number>;
  }
) {
  const metric = rule.count_distinct_target
    ? stats.distinctTargets
    : stats.eventCount;

  if (metric < rule.threshold) {
    return null;
  }

  return {
    severity: rule.resolveSeverity(stats),
    metric,
  };
}

export async function evaluateSecurityRules(
  code: SecurityEventCode,
  ipHashFull: string,
  now: Date = new Date()
): Promise<void> {
  const ip12 = ipHashFull.slice(0, 12);
  const matchingRules = SECURITY_RULES_V1.rules.filter((r) =>
    (r.source_codes as readonly string[]).includes(code)
  );

  for (const rule of matchingRules) {
    try {
      const windowStart = new Date(
        now.getTime() - rule.window_minutes * 60 * 1000
      );

      const rows = await db
        .select({
          action: auditEvents.action,
          detail: auditEvents.detail,
          created_at: auditEvents.created_at,
        })
        .from(auditEvents)
        .where(
          and(
            inArray(auditEvents.action, [...rule.source_codes]),
            gte(auditEvents.created_at, windowStart),
            or(
              sql`${auditEvents.detail}->>'ip' = ${ip12}`,
              sql`${auditEvents.detail}->>'ip_hash_prefix' = ${ip12}`
            )
          )
        );

      const countsByCode: Record<string, number> = {};
      const distinctTargetsSet = new Set<string>();
      let firstSeenAt = now;
      let lastSeenAt = windowStart;

      for (const row of rows) {
        countsByCode[row.action] = (countsByCode[row.action] ?? 0) + 1;
        const detail =
          row.detail && typeof row.detail === "object"
            ? (row.detail as Record<string, unknown>)
            : null;
        if (detail && typeof detail.target_hash === "string" && detail.target_hash) {
          distinctTargetsSet.add(detail.target_hash);
        }
        if (row.created_at < firstSeenAt) firstSeenAt = row.created_at;
        if (row.created_at > lastSeenAt) lastSeenAt = row.created_at;
      }

      const stats = {
        eventCount: rows.length,
        distinctTargets: distinctTargetsSet.size,
        countsByCode,
      };

      const triggered = evaluateRuleThreshold(rule, stats);
      if (!triggered) continue;

      const bucket = computeBucket(now, rule.window_minutes);
      const dedupeKey = computeDedupeKey(rule.rule_code, ip12, bucket);

      await upsertSecurityAlert({
        rule_code: rule.rule_code,
        severity: triggered.severity,
        subject_key: ip12,
        event_count: stats.eventCount,
        window_start: windowStart,
        window_end: now,
        first_seen_at: firstSeenAt,
        last_seen_at: lastSeenAt > windowStart ? lastSeenAt : now,
        dedupe_key: dedupeKey,
        summary_stats: {
          counts_by_code: countsByCode,
          distinct_targets: stats.distinctTargets,
          window_minutes: rule.window_minutes,
        },
        config_version: SECURITY_RULES_V1.config_version,
      });
    } catch (error) {
      console.error(`[SecurityRule Evaluate Error:${rule.rule_code}]:`, error);
    }
  }
}
