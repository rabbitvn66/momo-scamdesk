import { and, countDistinct, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { cases, entities, type EntityType } from "@/lib/db/schema";

/**
 * Điều kiện SQL dùng chung cho định nghĩa duy nhất "chỉ báo đã xác nhận" (D21).
 * Dùng chung cho Precheck và Lookup-lite.
 */
export function confirmedIndicatorCondition() {
  return eq(entities.lookup_eligible, true);
}

export async function countDistinctEligibleCasesForEntity(
  type: EntityType,
  valueNormalized: string
): Promise<{ ok: boolean; count: number }> {
  try {
    const rows = await db
      .select({
        count: countDistinct(entities.case_id),
      })
      .from(entities)
      .innerJoin(cases, eq(entities.case_id, cases.id))
      .where(
        and(
          eq(entities.type, type),
          eq(entities.value_normalized, valueNormalized),
          ne(cases.source, "sim"),
          inArray(cases.status, ["ready", "in_progress", "closed"])
        )
      );

    return { ok: true, count: Number(rows[0]?.count ?? 0) };
  } catch (error) {
    console.error("[Indicators Count Error]:", error);
    return { ok: false, count: 0 };
  }
}

export async function setEntitiesLookupEligible(
  caseId: string,
  entityIds: string[],
  eligible: boolean
): Promise<{ ok: boolean }> {
  if (entityIds.length === 0) return { ok: true };
  try {
    await db
      .update(entities)
      .set({ lookup_eligible: eligible })
      .where(and(eq(entities.case_id, caseId), inArray(entities.id, entityIds)));
    return { ok: true };
  } catch (error) {
    console.error("[Indicators Update Error]:", error);
    return { ok: false };
  }
}

export async function revokeAllCaseIndicators(
  caseId: string
): Promise<{ ok: boolean }> {
  try {
    await db
      .update(entities)
      .set({ lookup_eligible: false })
      .where(eq(entities.case_id, caseId));
    return { ok: true };
  } catch (error) {
    console.error("[Indicators Revoke All Error]:", error);
    return { ok: false };
  }
}
