import { and, count, desc, eq, gte, inArray, isNotNull, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  caseLinks,
  cases,
  entities,
  securityAlerts,
  securityReports,
} from "@/lib/db/schema";
import { buildCampaignClusters, type CampaignCluster } from "@/lib/ops/clusters";

export interface MetricResult<T> {
  ok: boolean;
  value: T | null;
}

export interface OpsSummary {
  generatedAt: string;
  pendingCases: MetricResult<number>;
  newCases24h: MetricResult<number>;
  urgentCases: MetricResult<number>;
  suspectedLinks: MetricResult<number>;
  confirmedIndicators: MetricResult<number>;
  openSecurityAlerts: MetricResult<{ total: number; high: number }>;
  newSecurityReports: MetricResult<number>;
  dailySeries14d: MetricResult<Array<{ date: string; count: number }>>;
  clusters: MetricResult<CampaignCluster[]>;
}

async function safeMetric<T>(fn: () => Promise<T>): Promise<MetricResult<T>> {
  try {
    const value = await fn();
    return { ok: true, value };
  } catch {
    console.error("[Ops Metric Error]");
    return { ok: false, value: null };
  }
}

export function bucketDailySeries14d(
  dates: readonly (Date | string)[],
  now: Date = new Date()
): Array<{ date: string; count: number }> {
  const buckets = new Map<string, number>();
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    buckets.set(d.toISOString().slice(0, 10), 0);
  }
  for (const raw of dates) {
    const iso = (raw instanceof Date ? raw : new Date(raw)).toISOString().slice(0, 10);
    if (buckets.has(iso)) {
      buckets.set(iso, (buckets.get(iso) ?? 0) + 1);
    }
  }
  return Array.from(buckets.entries()).map(([date, c]) => ({ date, count: c }));
}

export async function getOpsSummary(): Promise<OpsSummary> {
  const now = new Date();
  const since24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const since14d = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const since30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [
    pendingCases,
    newCases24h,
    urgentCases,
    suspectedLinks,
    confirmedIndicators,
    openSecurityAlerts,
    newSecurityReports,
    dailySeries14d,
    clusters,
  ] = await Promise.all([
    safeMetric(async () => {
      const r = await db
        .select({ value: count() })
        .from(cases)
        .where(
          and(
            ne(cases.source, "sim"),
            inArray(cases.status, ["ready", "in_progress"])
          )
        );
      return Number(r[0]?.value ?? 0);
    }),
    safeMetric(async () => {
      const r = await db
        .select({ value: count() })
        .from(cases)
        .where(and(ne(cases.source, "sim"), gte(cases.created_at, since24h)));
      return Number(r[0]?.value ?? 0);
    }),
    safeMetric(async () => {
      const r = await db
        .select({ value: count() })
        .from(cases)
        .where(
          and(
            ne(cases.source, "sim"),
            inArray(cases.status, ["ready", "in_progress"]),
            gte(cases.urgency_score, 4.0)
          )
        );
      return Number(r[0]?.value ?? 0);
    }),
    safeMetric(async () => {
      const r = await db
        .select({ value: count() })
        .from(caseLinks)
        .where(eq(caseLinks.status, "suspected_link"));
      return Number(r[0]?.value ?? 0);
    }),
    safeMetric(async () => {
      const r = await db
        .select({ value: count() })
        .from(entities)
        .where(eq(entities.lookup_eligible, true));
      return Number(r[0]?.value ?? 0);
    }),
    safeMetric(async () => {
      const [tot, hi] = await Promise.all([
        db
          .select({ value: count() })
          .from(securityAlerts)
          .where(eq(securityAlerts.status, "open")),
        db
          .select({ value: count() })
          .from(securityAlerts)
          .where(
            and(
              eq(securityAlerts.status, "open"),
              eq(securityAlerts.severity, "high")
            )
          ),
      ]);
      return {
        total: Number(tot[0]?.value ?? 0),
        high: Number(hi[0]?.value ?? 0),
      };
    }),
    safeMetric(async () => {
      const r = await db
        .select({ value: count() })
        .from(securityReports)
        .where(eq(securityReports.status, "new"));
      return Number(r[0]?.value ?? 0);
    }),
    safeMetric(async () => {
      const rows = await db
        .select({ created_at: cases.created_at })
        .from(cases)
        .where(and(ne(cases.source, "sim"), gte(cases.created_at, since14d)));
      return bucketDailySeries14d(
        rows.map((r) => r.created_at),
        now
      );
    }),
    safeMetric(async () => {
      const caseRows = await db
        .select({
          id: cases.id,
          source: cases.source,
          scenario_family: cases.scenario_family,
          created_at: cases.created_at,
        })
        .from(cases)
        .where(ne(cases.source, "sim"));

      if (caseRows.length === 0) return [];
      const nonSimIds = caseRows.map((c) => c.id);

      const edgeRows = await db
        .select({
          case_a: caseLinks.case_a,
          case_b: caseLinks.case_b,
          status: caseLinks.status,
          created_at: caseLinks.created_at,
        })
        .from(caseLinks)
        .where(
          and(
            eq(caseLinks.status, "confirmed_link"),
            gte(caseLinks.created_at, since30d),
            inArray(caseLinks.case_a, nonSimIds),
            inArray(caseLinks.case_b, nonSimIds)
          )
        )
        .orderBy(desc(caseLinks.created_at), desc(caseLinks.id))
        .limit(500);

      const baseClusters = buildCampaignClusters(edgeRows, caseRows, now);
      if (baseClusters.length === 0) return baseClusters;

      const clusterCaseIds = Array.from(new Set(baseClusters.flatMap((c) => c.case_ids)));
      try {
        const entityRows = await db
          .select({
            case_id: entities.case_id,
            type: entities.type,
            value_normalized: entities.value_normalized,
            confirmed_by: entities.confirmed_by,
            needs_confirmation: entities.needs_confirmation,
          })
          .from(entities)
          .where(
            and(
              inArray(entities.case_id, clusterCaseIds),
              isNotNull(entities.confirmed_by),
              eq(entities.needs_confirmation, false)
            )
          );
        return buildCampaignClusters(edgeRows, caseRows, now, entityRows);
      } catch {
        return baseClusters;
      }
    }),
  ]);

  return {
    generatedAt: now.toISOString(),
    pendingCases,
    newCases24h,
    urgentCases,
    suspectedLinks,
    confirmedIndicators,
    openSecurityAlerts,
    newSecurityReports,
    dailySeries14d,
    clusters,
  };
}
