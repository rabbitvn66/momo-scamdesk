/**
 * @file backfill-sim-cases.ts
 * @description Backfill idempotent cho dữ liệu hồ sơ mô phỏng (sim) cũ trong DB:
 * loại bỏ nhãn eval / enum lộ trong summary, raw_text, entities, giữ nguyên ID,
 * ground truth (sim_variants), campaign_id, status và quyết định của analyst.
 *
 * Cách chạy:
 *   npx tsx --env-file=.env.local scripts/backfill-sim-cases.ts --dry-run
 *   npx tsx --env-file=.env.local scripts/backfill-sim-cases.ts --apply
 */

import { eq } from "drizzle-orm";
import { db } from "../src/lib/db/client";
import { cases, entities, simVariants } from "../src/lib/db/schema";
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
  const apply = process.argv.includes("--apply");
  const dryRun = !apply || process.argv.includes("--dry-run");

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
      scenario_family: cases.scenario_family,
    })
    .from(cases)
    .where(eq(cases.source, "sim"));

  let updatedCases = 0;
  let updatedEntities = 0;

  for (const row of simCases) {
    const cleanVariant = variantByCaseId.get(row.id);
    const needsCaseUpdate =
      hasLeakedLabel(row.summary) ||
      hasLeakedLabel(row.raw_text) ||
      (cleanVariant ? row.summary !== cleanVariant.summary : false);

    if (needsCaseUpdate && cleanVariant) {
      updatedCases++;
      if (!dryRun) {
        await db
          .update(cases)
          .set({
            summary: cleanVariant.summary,
            raw_text: cleanVariant.raw_text,
            tactic_profile: cleanVariant.tactic_profile,
          })
          .where(eq(cases.id, row.id));
      }
    }

    if (cleanVariant) {
      const existingEntities = await db
        .select({ id: entities.id, type: entities.type, value_normalized: entities.value_normalized })
        .from(entities)
        .where(eq(entities.case_id, row.id));

      for (const ent of existingEntities) {
        if (hasLeakedLabel(ent.value_normalized)) {
          const replacement = cleanVariant.entities.find((e) => e.type === ent.type);
          if (replacement) {
            updatedEntities++;
            if (!dryRun) {
              await db
                .update(entities)
                .set({
                  value_normalized: replacement.value_normalized,
                  value_masked: replacement.value_normalized,
                })
                .where(eq(entities.id, ent.id));
            }
          }
        }
      }
    }
  }

  const totalVariants = await db.select({ id: simVariants.id }).from(simVariants);
  console.log(
    JSON.stringify({
      mode: dryRun ? "dry-run" : "apply",
      totalSimCases: simCases.length,
      totalSimVariants: totalVariants.length,
      casesToUpdate: updatedCases,
      entitiesToUpdate: updatedEntities,
    }),
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Backfill failed:", err);
    process.exit(1);
  });
