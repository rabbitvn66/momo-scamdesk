import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "../client";
import { defenseProposals, defenseTestRuns } from "../schema";
import { ProposalSchema, RunSchema, type DefenseProposal, type DefenseRun } from "@/lib/defense-lab/model";
import { LabInputError } from "@/lib/defense-lab/proposals";

export async function readLabSnapshot() {
  const runs = await db.select().from(defenseTestRuns).orderBy(desc(defenseTestRuns.created_at)).limit(20);
  const proposals = await db.select().from(defenseProposals).orderBy(desc(defenseProposals.created_at)).limit(100);
  return { runs: runs.map(row => RunSchema.parse(row.document)), proposals: proposals.map(row => ProposalSchema.parse(row.document)) };
}

export async function getLabRun(id: string) {
  const [row] = await db.select().from(defenseTestRuns).where(eq(defenseTestRuns.id, id)).limit(1);
  return row ? RunSchema.parse(row.document) : null;
}

export async function getLabProposal(id: string) {
  const [row] = await db.select().from(defenseProposals).where(eq(defenseProposals.id, id)).limit(1);
  return row ? ProposalSchema.parse(row.document) : null;
}

export async function insertLabRun(run: DefenseRun) {
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`defense-lab:${run.created_by}`}))`);
    const conditions = and(eq(defenseTestRuns.created_by, run.created_by), gte(defenseTestRuns.created_at, new Date(Date.now() - 3600000)));
    const [total] = await tx.select({ count: count() }).from(defenseTestRuns).where(conditions);
    const [ai] = await tx.select({ count: count() }).from(defenseTestRuns).where(and(conditions, sql`${defenseTestRuns.document}->>'mode' = 'ai'`));
    if (total.count >= 10 || run.mode === "ai" && ai.count >= 4) throw new LabInputError("Đã đạt giới hạn 10 lần chạy hoặc 4 lần chạy AI mỗi giờ. Vui lòng thử lại sau.", "rate_limited");
    await tx.insert(defenseTestRuns).values({ id: run.id, created_by: run.created_by, document: RunSchema.parse(run) });
    return run;
  });
}

/** Short row lock only; production AI runs outside this transaction. */
export async function updateLabRun(id: string, change: (run: DefenseRun) => DefenseRun) {
  return db.transaction(async tx => {
    const [row] = await tx.select().from(defenseTestRuns).where(eq(defenseTestRuns.id, id)).for("update");
    if (!row) throw new LabInputError("Không tìm thấy lần chạy.", "not_found");
    const next = RunSchema.parse(change(RunSchema.parse(row.document)));
    await tx.update(defenseTestRuns).set({ document: next }).where(eq(defenseTestRuns.id, id));
    return next;
  });
}

export async function insertLabProposal(proposal: DefenseProposal) {
  await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`defense-proposal:${proposal.run_id}:${proposal.fixture_id}`}))`);
    const [existing] = await tx.select({ id: defenseProposals.id }).from(defenseProposals)
      .where(and(eq(defenseProposals.run_id, proposal.run_id), sql`${defenseProposals.document}->>'fixture_id' = ${proposal.fixture_id}`)).limit(1);
    if (existing) throw new LabInputError("Khoảng trống của tình huống này đã có đề xuất.");
    await tx.insert(defenseProposals).values({ id: proposal.id, run_id: proposal.run_id, document: ProposalSchema.parse(proposal) });
  });
  return proposal;
}

export async function updateLabProposal(id: string, change: (proposal: DefenseProposal) => DefenseProposal) {
  return db.transaction(async tx => {
    const [row] = await tx.select().from(defenseProposals).where(eq(defenseProposals.id, id)).for("update");
    if (!row) throw new LabInputError("Không tìm thấy đề xuất.", "not_found");
    const next = ProposalSchema.parse(change(ProposalSchema.parse(row.document)));
    await tx.update(defenseProposals).set({ status: next.status, document: next }).where(eq(defenseProposals.id, id));
    return next;
  });
}
