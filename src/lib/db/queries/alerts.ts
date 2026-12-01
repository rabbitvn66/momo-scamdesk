import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { cases } from "@/lib/db/schema";
import {
  ALERT_SCENARIO_FAMILIES,
  aggregateAlerts,
  sanitizeAlertCase,
  type AlertsAggregateResult,
} from "@/lib/alerts/aggregate";

export interface AlertsQueryResult {
  ok: boolean;
  data: AlertsAggregateResult | null;
}

export async function getPublicAlertsAggregate(): Promise<AlertsQueryResult> {
  try {
    const rows = await db
      .select({
        outcome: cases.outcome,
        is_synthetic: cases.is_synthetic,
        scenario_family: cases.scenario_family,
        updated_at: cases.updated_at,
        tactic_profile: cases.tactic_profile,
      })
      .from(cases)
      .where(
        and(
          eq(cases.outcome, "confirmed_scam"),
          inArray(cases.scenario_family, [...ALERT_SCENARIO_FAMILIES])
        )
      );

    const sanitized = rows.map((row) => sanitizeAlertCase(row));
    return {
      ok: true,
      data: aggregateAlerts(sanitized),
    };
  } catch (error) {
    console.error("[Alerts Query Error]:", error);
    return {
      ok: false,
      data: null,
    };
  }
}
