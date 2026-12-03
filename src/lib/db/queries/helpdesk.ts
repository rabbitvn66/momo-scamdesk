import { and, desc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { auditEvents, helpdeskRequests } from "@/lib/db/schema";

export async function listHelpdeskRequests() {
  // Operational queue must never expose an unintegrated drill row or its internal metadata.
  return db.select().from(helpdeskRequests).where(ne(helpdeskRequests.source, "drill"))
    .orderBy(sql`case ${helpdeskRequests.status} when 'open' then 0 when 'in_progress' then 1 else 2 end`,
      sql`case ${helpdeskRequests.priority} when 'high' then 0 when 'medium' then 1 else 2 end`,
      desc(helpdeskRequests.created_at)).limit(100);
}

export async function createHelpdeskRequest(input: { summary: string; priority: "low" | "medium" | "high"; actorId: string }) {
  return db.transaction(async tx => {
    const [item] = await tx.insert(helpdeskRequests).values({
      reference: `DEMO-IT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      source: "internal", summary: input.summary, priority: input.priority,
    }).returning();
    if (!item) throw new Error("Không tạo được yêu cầu");
    await tx.insert(auditEvents).values({ actor: "analyst", action: "helpdesk_created", target_type: "helpdesk_request", target_id: item.id, detail: { actor_id: input.actorId } });
    return item;
  });
}

export async function advanceHelpdeskRequest(id: string, expected: "open" | "in_progress", next: "in_progress" | "resolved", actorId: string) {
  return db.transaction(async tx => {
    const [item] = await tx.update(helpdeskRequests).set({ status: next, assignee: actorId, updated_at: new Date() })
      .where(and(eq(helpdeskRequests.id, id), eq(helpdeskRequests.status, expected), ne(helpdeskRequests.source, "drill"),
        expected === "in_progress" ? eq(helpdeskRequests.assignee, actorId) : undefined)).returning();
    if (!item) return null;
    await tx.insert(auditEvents).values({ actor: "analyst", action: "helpdesk_status_changed", target_type: "helpdesk_request", target_id: id, detail: { actor_id: actorId, from: expected, to: next } });
    return item;
  });
}
