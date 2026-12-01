import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  securityReports,
  type SecurityReportArea,
  type SecurityReportCategory,
  type SecurityReportSeverity,
  type SecurityReportStatus,
} from "@/lib/db/schema";

export type SecurityReportRow = typeof securityReports.$inferSelect;

const RETENTION_DAYS = 30;

export async function createSecurityReport(input: {
  category: SecurityReportCategory;
  area: SecurityReportArea;
  reporter_severity: SecurityReportSeverity;
  description: string;
  subject_key: string;
}): Promise<{ ok: boolean; id: string | null }> {
  try {
    const now = new Date();
    const deleteAfter = new Date(now.getTime() + RETENTION_DAYS * 24 * 60 * 60 * 1000);
    const rows = await db
      .insert(securityReports)
      .values({
        category: input.category,
        area: input.area,
        reporter_severity: input.reporter_severity,
        description: input.description,
        status: "new",
        subject_key: input.subject_key,
        delete_after: deleteAfter,
      })
      .returning({ id: securityReports.id });

    return { ok: true, id: rows[0]?.id ?? null };
  } catch (error) {
    console.error("[SecurityReports Create Error]:", error);
    return { ok: false, id: null };
  }
}

export async function countNewSecurityReports(): Promise<{
  ok: boolean;
  count: number;
}> {
  try {
    const rows = await db
      .select({ value: count() })
      .from(securityReports)
      .where(eq(securityReports.status, "new"));
    return { ok: true, count: Number(rows[0]?.value ?? 0) };
  } catch (error) {
    console.error("[SecurityReports CountNew Error]:", error);
    return { ok: false, count: 0 };
  }
}

export async function countNewSecurityReportsBySubject(
  subjectKey: string
): Promise<{ ok: boolean; count: number }> {
  try {
    const rows = await db
      .select({ value: count() })
      .from(securityReports)
      .where(
        and(
          eq(securityReports.status, "new"),
          eq(securityReports.subject_key, subjectKey)
        )
      );
    return { ok: true, count: Number(rows[0]?.value ?? 0) };
  } catch (error) {
    console.error("[SecurityReports CountBySubject Error]:", error);
    return { ok: false, count: 0 };
  }
}

export async function listSecurityReports(filters?: {
  status?: SecurityReportStatus;
  category?: SecurityReportCategory;
  limit?: number;
  offset?: number;
}): Promise<{ ok: boolean; items: SecurityReportRow[]; newCount: number }> {
  try {
    const conditions = [];
    if (filters?.status) {
      conditions.push(eq(securityReports.status, filters.status));
    }
    if (filters?.category) {
      conditions.push(eq(securityReports.category, filters.category));
    }

    const items = await db
      .select()
      .from(securityReports)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(securityReports.created_at))
      .limit(filters?.limit ?? 50)
      .offset(filters?.offset ?? 0);

    const newRes = await countNewSecurityReports();
    return { ok: true, items, newCount: newRes.count };
  } catch (error) {
    console.error("[SecurityReports List Error]:", error);
    return { ok: false, items: [], newCount: 0 };
  }
}

export async function getSecurityReportById(
  id: string
): Promise<{ ok: boolean; item: SecurityReportRow | null }> {
  try {
    const rows = await db
      .select()
      .from(securityReports)
      .where(eq(securityReports.id, id))
      .limit(1);
    return { ok: true, item: rows[0] ?? null };
  } catch (error) {
    console.error("[SecurityReports GetById Error]:", error);
    return { ok: false, item: null };
  }
}

export async function updateSecurityReportStatus(
  id: string,
  params: {
    status: SecurityReportStatus;
    resolution_note?: string | null;
    resolved_by?: string | null;
    closed_at?: Date | null;
  }
): Promise<{ ok: boolean; item: SecurityReportRow | null }> {
  try {
    const rows = await db
      .update(securityReports)
      .set({
        status: params.status,
        resolution_note: params.resolution_note,
        resolved_by: params.resolved_by,
        closed_at: params.closed_at,
        updated_at: new Date(),
      })
      .where(eq(securityReports.id, id))
      .returning();
    return { ok: true, item: rows[0] ?? null };
  } catch (error) {
    console.error("[SecurityReports UpdateStatus Error]:", error);
    return { ok: false, item: null };
  }
}
