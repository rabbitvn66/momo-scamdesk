import type { AdvisoryCategory } from "@/lib/db/schema";

export const ADVISORY_RULES_V1 = {
  config_version: "advisory_rules_v1",
  illustrative: true as const,
  window_days: 7,
  min_total_cases: 3,
  min_confirmed_cases: 2,
} as const;

/**
 * Các vector tiếp cận mang tính kỹ thuật (web, email, sms) được phân loại vào nhóm cyber;
 * các vector còn lại (call, social_chat, in_person, other) tính vào fraud.
 */
export const CYBER_VECTOR_SLUGS = new Set<string>(["web", "email", "sms"]);

export interface WhitelistedSignalCase {
  scenario_family: string | null;
  created_at: Date | string;
  outcome: string | null;
  source: string;
  attack_vector?: string | null;
  impersonated_role?: string | null;
  requested_action?: string | null;
  payment_channel?: string | null;
}

export interface AdvisorySignalSuggestion {
  dedupe_key: string;
  scenario_family: string;
  category: AdvisoryCategory;
  title: string;
  evidence: {
    total: number;
    confirmed_count: number;
    window_days: number;
    first_seen: string;
    last_seen: string;
    top_vectors: Array<{ slug: string; count: number }>;
    top_roles: Array<{ slug: string; count: number }>;
    top_actions: Array<{ slug: string; count: number }>;
    top_channels: Array<{ slug: string; count: number }>;
  };
}

export function getIsoYearWeek(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function top3(map: Map<string, number>): Array<{ slug: string; count: number }> {
  return Array.from(map.entries())
    .map(([slug, count]) => ({ slug, count }))
    .sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug))
    .slice(0, 3);
}

const FAMILY_TITLES: Record<string, string> = {
  police_impersonation: "Cảnh báo thủ đoạn giả danh cơ quan chức năng",
  investment_or_job: "Cảnh báo bẫy đầu tư và việc làm trực tuyến",
  fake_receipt: "Cảnh báo giả mạo biên lai chuyển khoản",
};

export function computeAdvisorySignals(
  cases: readonly WhitelistedSignalCase[],
  now: Date = new Date()
): AdvisorySignalSuggestion[] {
  const cutoffMs = now.getTime() - ADVISORY_RULES_V1.window_days * 24 * 60 * 60 * 1000;
  const isoWeek = getIsoYearWeek(now);

  const buckets = new Map<
    string,
    {
      total: number;
      confirmed: number;
      hasCyberVector: boolean;
      firstMs: number;
      lastMs: number;
      vectors: Map<string, number>;
      roles: Map<string, number>;
      actions: Map<string, number>;
      channels: Map<string, number>;
    }
  >();

  for (const c of cases) {
    if (c.source === "sim") continue;
    if (!c.scenario_family || c.scenario_family === "other") continue;

    const ms =
      c.created_at instanceof Date ? c.created_at.getTime() : Date.parse(c.created_at);
    if (!Number.isFinite(ms) || ms < cutoffMs || ms > now.getTime()) continue;

    let b = buckets.get(c.scenario_family);
    if (!b) {
      b = {
        total: 0,
        confirmed: 0,
        hasCyberVector: false,
        firstMs: ms,
        lastMs: ms,
        vectors: new Map(),
        roles: new Map(),
        actions: new Map(),
        channels: new Map(),
      };
      buckets.set(c.scenario_family, b);
    }

    b.total += 1;
    if (c.outcome === "confirmed_scam") b.confirmed += 1;
    if (ms < b.firstMs) b.firstMs = ms;
    if (ms > b.lastMs) b.lastMs = ms;

    if (c.attack_vector) {
      b.vectors.set(c.attack_vector, (b.vectors.get(c.attack_vector) ?? 0) + 1);
      if (CYBER_VECTOR_SLUGS.has(c.attack_vector)) b.hasCyberVector = true;
    }
    if (c.impersonated_role) {
      b.roles.set(c.impersonated_role, (b.roles.get(c.impersonated_role) ?? 0) + 1);
    }
    if (c.requested_action) {
      b.actions.set(c.requested_action, (b.actions.get(c.requested_action) ?? 0) + 1);
    }
    if (c.payment_channel) {
      b.channels.set(c.payment_channel, (b.channels.get(c.payment_channel) ?? 0) + 1);
    }
  }

  const suggestions: AdvisorySignalSuggestion[] = [];
  for (const [family, b] of buckets.entries()) {
    if (
      b.total < ADVISORY_RULES_V1.min_total_cases &&
      b.confirmed < ADVISORY_RULES_V1.min_confirmed_cases
    ) {
      continue;
    }

    suggestions.push({
      dedupe_key: `sys:${family}:${isoWeek}`,
      scenario_family: family,
      category: b.hasCyberVector ? "cyber" : "fraud",
      title: FAMILY_TITLES[family] ?? `Cảnh báo thủ đoạn ${family}`,
      evidence: {
        total: b.total,
        confirmed_count: b.confirmed,
        window_days: ADVISORY_RULES_V1.window_days,
        first_seen: new Date(b.firstMs).toISOString(),
        last_seen: new Date(b.lastMs).toISOString(),
        top_vectors: top3(b.vectors),
        top_roles: top3(b.roles),
        top_actions: top3(b.actions),
        top_channels: top3(b.channels),
      },
    });
  }

  return suggestions;
}

export function canPublishPublicSystemAdvisory(evidence: unknown): boolean {
  if (!evidence || typeof evidence !== "object") return false;
  const ev = evidence as Record<string, unknown>;
  const total = ev.total;
  const confirmed = ev.confirmed_count;
  return typeof total === "number" && Number.isSafeInteger(total) && total >= ADVISORY_RULES_V1.min_total_cases
    && typeof confirmed === "number" && Number.isSafeInteger(confirmed) && confirmed >= ADVISORY_RULES_V1.min_confirmed_cases && confirmed <= total;
}

export function computeSecurityDigest(
  alerts: ReadonlyArray<{ rule_code: string; severity: string; created_at: Date | string }>,
  reports: ReadonlyArray<{ category: string; created_at: Date | string }>,
  now: Date = new Date()
) {
  const cutoffMs = now.getTime() - ADVISORY_RULES_V1.window_days * 24 * 60 * 60 * 1000;
  const alertsByRule: Record<string, number> = {};
  const alertsBySeverity: Record<string, number> = {};
  let totalAlerts = 0;

  for (const a of alerts) {
    const ms = a.created_at instanceof Date ? a.created_at.getTime() : Date.parse(a.created_at);
    if (Number.isNaN(ms) || ms < cutoffMs) continue;
    totalAlerts += 1;
    alertsByRule[a.rule_code] = (alertsByRule[a.rule_code] ?? 0) + 1;
    alertsBySeverity[a.severity] = (alertsBySeverity[a.severity] ?? 0) + 1;
  }

  const reportsByCategory: Record<string, number> = {};
  let totalReports = 0;
  for (const r of reports) {
    const ms = r.created_at instanceof Date ? r.created_at.getTime() : Date.parse(r.created_at);
    if (Number.isNaN(ms) || ms < cutoffMs) continue;
    totalReports += 1;
    reportsByCategory[r.category] = (reportsByCategory[r.category] ?? 0) + 1;
  }

  if (totalAlerts === 0 && totalReports === 0) return null;

  const isoWeek = getIsoYearWeek(now);
  return {
    dedupe_key: `secdigest:${isoWeek}`,
    audience: "staff" as const,
    category: "cyber" as const,
    origin: "system_security" as const,
    title: `Bản tin an ninh nội bộ (${isoWeek})`,
    evidence: {
      window_days: ADVISORY_RULES_V1.window_days,
      total_alerts: totalAlerts,
      alerts_by_rule: alertsByRule,
      alerts_by_severity: alertsBySeverity,
      total_reports: totalReports,
      reports_by_category: reportsByCategory,
    },
  };
}
