/**
 * @file backfill-sim-cases.ts
 * @description Backfill idempotent cho dữ liệu hồ sơ mô phỏng (sim) cũ trong DB:
 * chỉ sửa summary có nhãn eval; giữ nguyên raw_text, entities, ID,
 * ground truth (sim_variants), campaign_id, status và quyết định của analyst.
 *
 * Cách chạy:
 *   npx tsx --env-file=.env.local scripts/backfill-sim-cases.ts --dry-run
 *   npx tsx --env-file=.env.local scripts/backfill-sim-cases.ts --apply
 */

import { and, eq } from "drizzle-orm";
import { db } from "../src/lib/db/client";
import { cases, simVariants } from "../src/lib/db/schema";
import { SCENARIOS, generateVariantsFromScenario, type SimVariant } from "../src/lib/sim/variants";

const LEAKED_PATTERNS = [
  "[Mô phỏng]",
  "hard_positive",
  "hard_negative",
  "easy_negative",
  "HARD_POSITIVE",
  "HARD_NEGATIVE",
  "EASY_NEGATIVE",
  "investment_or_job",
  "police_impersonation",
  "fake_receipt",
];

function hasLeakedLabel(text: string | null | undefined): boolean {
  if (!text) return false;
  return LEAKED_PATTERNS.some((pattern) => text.includes(pattern));
}

async function main() {
  const apply = process.argv.includes("--apply") && !process.argv.includes("--dry-run");

  // Build lookup map from deterministic case_id -> regenerated clean SimVariant
  const variantByCaseId = new Map<string, SimVariant>();
  for (const scenario of SCENARIOS) {
    for (const variant of generateVariantsFromScenario(scenario.id, 20)) {
      variantByCaseId.set(variant.case_id, variant);
    }
  }

  const simCases = await db
    .select({
      id: cases.id,
      summary: cases.summary,
      raw_text: cases.raw_text,
      is_synthetic: cases.is_synthetic,
    })
    .from(cases)
    .where(and(eq(cases.source, "sim"), eq(cases.is_synthetic, true)));

  const lineage = await db.select({ case_id: simVariants.case_id }).from(simVariants);
  const knownCaseIds = new Set(lineage.map((row) => row.case_id).filter((id): id is string => Boolean(id)));

  let updatedCases = 0;
  let unsafeRawText = 0;
  const summaryUpdates: Array<{ id: string; previous: string; summary: string }> = [];

  for (const row of simCases) {
    const cleanVariant = knownCaseIds.has(row.id) ? variantByCaseId.get(row.id) : undefined;
    if (cleanVariant && hasLeakedLabel(row.raw_text)) unsafeRawText++;
    const needsCaseUpdate = Boolean(cleanVariant && hasLeakedLabel(row.summary));

    if (needsCaseUpdate && cleanVariant && row.summary !== null) {
      updatedCases++;
      summaryUpdates.push({ id: row.id, previous: row.summary, summary: cleanVariant.summary });
    }
    // Never rewrite raw_text, tactic_profile or entities: they are evidence and
    // matching inputs, and regeneration would break excerpts or existing links.
  }

  let appliedCases = 0;
  if (apply) {
    await db.transaction(async (tx) => {
      for (const update of summaryUpdates) {
        const changed = await tx.update(cases).set({ summary: update.summary }).where(and(
          eq(cases.id, update.id), eq(cases.source, "sim"), eq(cases.is_synthetic, true), eq(cases.summary, update.previous),
        )).returning({id:cases.id});
        appliedCases += changed.length;
      }
    });
  }

  const totalVariants = await db.select({ id: simVariants.id }).from(simVariants);
  console.log(
    JSON.stringify({
      mode: apply ? "apply" : "dry-run",
      totalSimCases: simCases.length,
      totalSimVariants: totalVariants.length,
      casesToUpdate: updatedCases,
      appliedCases,
      skippedConcurrentChanges: apply ? updatedCases - appliedCases : 0,
      entitiesToUpdate: 0,
      profilesToUpdate: 0,
      skippedRawTextWithLabels: unsafeRawText,
    }),
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Backfill failed:", err);
    process.exit(1);
  });
