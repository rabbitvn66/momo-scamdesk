import { and, count, desc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  securityAlerts,
  type SecurityAlertSeverity,
  type SecurityAlertStatus,
} from "@/lib/db/schema";

export type SecurityAlertRow = typeof securityAlerts.$inferSelect;

export interface UpsertSecurityAlertInput {
  rule_code: string;
  severity: SecurityAlertSeverity;
  subject_key: string;
  event_count: number;
  window_start: Date;
  window_end: Date;
  first_seen_at: Date;
  last_seen_at: Date;
  dedupe_key: string;
  summary_stats: Record<string, unknown>;
  config_version: string;
}

export async function upsertSecurityAlert(
  input: UpsertSecurityAlertInput
): Promise<{ ok: boolean }> {
  try {
    await db
      .insert(securityAlerts)
      .values({
        rule_code: input.rule_code,
        severity: input.severity,
        status: "open",
        subject_key: input.subject_key,
        event_count: input.event_count,
        window_start: input.window_start,
        window_end: input.window_end,
        first_seen_at: input.first_seen_at,
        last_seen_at: input.last_seen_at,
        dedupe_key: input.dedupe_key,
        summary_stats: input.summary_stats,
        config_version: input.config_version,
      })
      .onConflictDoUpdate({
        target: securityAlerts.dedupe_key,
        set: {
          event_count: sql`excluded.event_count`,
          last_seen_at: sql`excluded.last_seen_at`,
          severity: sql`CASE
            WHEN ${securityAlerts.severity} = 'high' OR excluded.severity = 'high' THEN 'high'
            WHEN ${securityAlerts.severity} = 'medium' OR excluded.severity = 'medium' THEN 'medium'
            ELSE 'low'
          END`,
          summary_stats: sql`excluded.summary_stats`,
          updated_at: new Date(),
        },
        setWhere: ne(securityAlerts.status, "closed"),
      });

    return { ok: true };
  } catch (error) {
    console.error("[SecurityAlerts Upsert Error]:", error);
    return { ok: false };
  }
}

export async function countOpenSecurityAlerts(): Promise<{
  ok: boolean;
  count: number;
}> {
  try {
    const rows = await db
      .select({ value: count() })
      .from(securityAlerts)
      .where(eq(securityAlerts.status, "open"));
    return { ok: true, count: Number(rows[0]?.value ?? 0) };
  } catch (error) {
    console.error("[SecurityAlerts Count Error]:", error);
    return { ok: false, count: 0 };
  }
}

export async function listSecurityAlerts(filters?: {
  status?: SecurityAlertStatus;
  severity?: SecurityAlertSeverity;
  limit?: number;
}): Promise<{ ok: boolean; items: SecurityAlertRow[]; openCount: number }> {
  try {
    const conditions = [];
    if (filters?.status) {
      conditions.push(eq(securityAlerts.status, filters.status));
    }
    if (filters?.severity) {
      conditions.push(eq(securityAlerts.severity, filters.severity));
    }

    const items = await db
      .select()
      .from(securityAlerts)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(securityAlerts.last_seen_at))
      .limit(filters?.limit ?? 50);

    const openRes = await countOpenSecurityAlerts();
    return { ok: true, items, openCount: openRes.count };
  } catch (error) {
    console.error("[SecurityAlerts List Error]:", error);
    return { ok: false, items: [], openCount: 0 };
  }
}

export async function getSecurityAlertById(
  id: string
): Promise<{ ok: boolean; item: SecurityAlertRow | null }> {
  try {
    const rows = await db
      .select()
      .from(securityAlerts)
      .where(eq(securityAlerts.id, id))
      .limit(1);
    return { ok: true, item: rows[0] ?? null };
  } catch (error) {
    console.error("[SecurityAlerts GetById Error]:", error);
    return { ok: false, item: null };
  }
}

export async function updateSecurityAlertStatus(
  id: string,
  params: {
    status: SecurityAlertStatus;
    resolution_note?: string | null;
    resolved_by?: string | null;
    closed_at?: Date | null;
  }
): Promise<{ ok: boolean; item: SecurityAlertRow | null }> {
  try {
    const rows = await db
      .update(securityAlerts)
      .set({
        status: params.status,
        resolution_note: params.resolution_note,
        resolved_by: params.resolved_by,
        closed_at: params.closed_at,
        updated_at: new Date(),
      })
      .where(eq(securityAlerts.id, id))
      .returning();
    return { ok: true, item: rows[0] ?? null };
  } catch (error) {
    console.error("[SecurityAlerts UpdateStatus Error]:", error);
    return { ok: false, item: null };
  }
}

export async function saveSecurityAlertAiNote(
  id: string,
  aiNote: Record<string, unknown>
): Promise<{ ok: boolean }> {
  try {
    await db
      .update(securityAlerts)
      .set({
        ai_note: aiNote,
        updated_at: new Date(),
      })
      .where(eq(securityAlerts.id, id));
    return { ok: true };
  } catch (error) {
    console.error("[SecurityAlerts SaveAiNote Error]:", error);
    return { ok: false };
  }
}
