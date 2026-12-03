import { and, eq, sql } from "drizzle-orm";
import { db } from "../client";
import { cases, entities, auditEvents, caseLinks } from "../schema";
import { ConfirmationError, planAnalystConfirmation, type AnalystConfirmInput } from "@/lib/cases/analyst-confirm";
import { calculateUrgencyScore } from "@/lib/triage/urgency";
import { planReporterConfirmation, type ReporterConfirmInput } from "@/lib/cases/reporter-confirm";

export async function confirmCaseAsAnalyst(id: string, input: AnalystConfirmInput) {
  return db.transaction(async tx => {
    const [row] = await tx.select().from(cases).where(eq(cases.id, id)).for("update");
    if (!row) return "not_found" as const;
    if (row.status !== "degraded" && row.status !== "needs_confirmation") throw new ConfirmationError("Hồ sơ không còn ở trạng thái cần xác nhận.");
    const existing = await tx.select().from(entities).where(eq(entities.case_id, id)).for("update");
    const plan = planAnalystConfirmation(input, existing, row.amount_vnd);
    const state = { ...((row.field_state as Record<string, string> | null) ?? {}) };
    for (const [entityId, values] of plan.updates) {
      await tx.update(entities).set({ ...values, needs_confirmation: false, confirmed_by: "analyst", lookup_eligible: false }).where(and(eq(entities.id, entityId), eq(entities.case_id, id)));
      const entity = existing.find(e => e.id === entityId);
      if (entity) state[entity.type] = "analyst_confirmed";
    }
    if (plan.inserts.length) {
      await tx.insert(entities).values(plan.inserts.map(entity => ({ ...entity, case_id: id, confirmed_by: "analyst" as const, needs_confirmation: false, lookup_eligible: false })));
      for (const entity of plan.inserts) state[entity.type] = "analyst_confirmed";
    }
    if (input.amount_vnd !== undefined) state.amount_vnd = "analyst_confirmed";
    const [linked] = await tx.select({ count: sql<number>`count(*)`.mapWith(Number) }).from(caseLinks).where(sql`(${caseLinks.case_a} = ${id} OR ${caseLinks.case_b} = ${id}) AND ${caseLinks.status} NOT IN ('rejected_link','removed_link')`);
    await tx.update(cases).set({ status: "ready", amount_vnd: plan.amount, field_state: state, urgency_score: calculateUrgencyScore({ amountVnd: plan.amount, transactionTime: row.transaction_time, linkedCasesCount: linked?.count ?? 0 }), updated_at: new Date() }).where(eq(cases.id, id));
    await tx.insert(auditEvents).values({ actor: "analyst", action: "analyst_confirm_case", target_type: "case", target_id: id, detail: { previous_status: row.status, new_status: "ready", count: plan.updates.size + plan.inserts.length } });
    return "ready" as const;
  });
}

/** Same parent lock as analyst confirmation and case decisions. */
export async function confirmCaseAsReporter(id: string, input: ReporterConfirmInput, expectedTokenHash: string) {
  return db.transaction(async tx => {
    const [row] = await tx.select().from(cases).where(eq(cases.id, id)).for("update");
    if (!row || row.source !== "reporter" || !row.access_token || row.access_token !== expectedTokenHash) return "not_found" as const;
    const [referral] = await tx.select({ id: auditEvents.id }).from(auditEvents)
      .where(and(eq(auditEvents.action, "precheck_referred"), eq(auditEvents.target_type, "case"), eq(auditEvents.target_id, id))).limit(1);
    if (referral) return "not_found" as const;
    const existing = await tx.select().from(entities).where(eq(entities.case_id, id)).for("update");
    const plan = planReporterConfirmation(input, row, existing);
    for (const [entityId, values] of plan.updates) {
      await tx.update(entities).set({ ...values, needs_confirmation: false, confirmed_by: "reporter", lookup_eligible: false })
        .where(and(eq(entities.id, entityId), eq(entities.case_id, id)));
    }
    if (plan.inserts.length) await tx.insert(entities).values(plan.inserts.map(entity => ({
      ...entity, case_id: id, confirmed_by: "reporter" as const, needs_confirmation: false, lookup_eligible: false,
    })));
    const [linked] = await tx.select({ count: sql<number>`count(*)`.mapWith(Number) }).from(caseLinks)
      .where(sql`(${caseLinks.case_a} = ${id} OR ${caseLinks.case_b} = ${id}) AND ${caseLinks.status} NOT IN ('rejected_link','removed_link')`);
    await tx.update(cases).set({
      status: "ready", amount_vnd: plan.amount, transaction_time: plan.transactionTime, field_state: plan.fieldState,
      urgency_score: calculateUrgencyScore({ amountVnd: plan.amount, transactionTime: plan.transactionTime, linkedCasesCount: linked?.count ?? 0 }),
      updated_at: new Date(),
    }).where(eq(cases.id, id));
    await tx.insert(auditEvents).values({ actor: "reporter", action: "reporter_confirm", target_type: "case", target_id: id,
      detail: { changedFields: plan.changedFields, amountConfirmed: input.amount_vnd !== undefined, timeConfirmed: input.transaction_time !== undefined,
        addedEntitiesCount: plan.inserts.length, previous_status: row.status, new_status: "ready" },
    });
    return "ready" as const;
  });
}
