import { and, countDistinct, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { evaluateIndicatorEligibility } from "@/lib/indicators/eligibility";
import { cases, entities, auditEvents, type EntityType } from "@/lib/db/schema";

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
  } catch {
    console.error("[Indicators Count Error]");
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
  } catch {
    console.error("[Indicators Update Error]");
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
  } catch {
    console.error("[Indicators Revoke All Error]");
    return { ok: false };
  }
}

export type IndicatorMutation = { action: "promote" | "revoke"; entity_ids: string[]; reason: string };
/** Serialize with analyst conclusion changes; never commit a flag without audit. */
export async function mutateCaseIndicators(caseId: string, input: IndicatorMutation, analystId: string) {
  return db.transaction(async tx => {
    const [parent] = await tx.select().from(cases).where(eq(cases.id, caseId)).for("update");
    if (!parent) return null;
    const rows = await tx.select().from(entities).where(eq(entities.case_id, caseId)).for("update");
    const byId = new Map(rows.map(row => [row.id,row]));
    const skipped: { entity_id: string; reason_code: string }[] = [];
    const eligible: string[] = [];
    for (const id of new Set(input.entity_ids)) {
      const entity = byId.get(id);
      if (!entity) { skipped.push({ entity_id: id, reason_code: "not_in_case" }); continue; }
      if (input.action === "revoke") { eligible.push(id); continue; }
      if (parent.source === "sim" || !["ready","in_progress","closed"].includes(parent.status)) {
        skipped.push({ entity_id: id, reason_code: "case_not_eligible" }); continue;
      }
      const [result] = await tx.select({count: countDistinct(entities.case_id)}).from(entities)
        .innerJoin(cases, eq(entities.case_id, cases.id))
        .where(and(eq(entities.type,entity.type),eq(entities.value_normalized,entity.value_normalized),
          ne(cases.source,"sim"),inArray(cases.status,["ready","in_progress","closed"])));
      const rule = evaluateIndicatorEligibility({ caseOutcome: parent.outcome, confirmedBy: entity.confirmed_by,
        needsConfirmation: Boolean(entity.needs_confirmation), distinctCasesCount: Number(result?.count ?? 0) });
      if (rule.eligible) eligible.push(id);
      else skipped.push({entity_id:id,reason_code:rule.reason_code});
    }
    if (eligible.length) await tx.update(entities).set({lookup_eligible:input.action === "promote"})
      .where(and(eq(entities.case_id,caseId),inArray(entities.id,eligible)));
    const promoted = input.action === "promote";
    await tx.insert(auditEvents).values({actor:"analyst",action:promoted ? "indicators_promoted" : "indicators_revoked",
      target_type:"case",target_id:caseId,detail:{case_id:caseId,analyst_id:analystId,
        ...(promoted ? {promoted_count:eligible.length,promoted_ids:eligible} : {revoked_count:eligible.length,revoked_ids:eligible}),
        skipped,reason:input.reason}});
    return promoted ? {promoted:eligible,skipped} : {revoked:eligible,skipped};
  });
}
