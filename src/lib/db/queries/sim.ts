import { db } from "../client";
import { simCampaigns, simVariants } from "../schema";
import { eq } from "drizzle-orm";
import { cases, entities } from "../schema";
import { SCENARIOS, GENERATOR_VERSION, type SimVariant } from "../../sim/variants";
import { generateDeterministicUuid } from "../../seed/loader";

/**
 * @file sim.ts
 * @description Truy vấn kịch bản và biến thể simulator.
 */

export async function getSimCampaigns() {
  return await db.select().from(simCampaigns);
}

export async function getVariantsByCampaign(campaignId: string) {
  return await db.select().from(simVariants).where(eq(simVariants.campaign_id, campaignId));
}

export async function saveSimVariants(variants: SimVariant[]): Promise<{ inserted: number; unchanged: number }> {
  return db.transaction(async (tx) => {
    let inserted = 0;
    let unchanged = 0;
    for (const scenario of SCENARIOS) {
      await tx.insert(simCampaigns).values({
        id: scenario.id,
        scenario_family: scenario.scenario_family,
        definition: { ...scenario.definition, is_synthetic: true },
        generator_version: GENERATOR_VERSION,
      }).onConflictDoUpdate({ target: simCampaigns.id, set: { definition: { ...scenario.definition, is_synthetic: true }, generator_version: GENERATOR_VERSION } });
      await tx.insert(simCampaigns).values({
        id: `${scenario.id}_alternate`,
        scenario_family: scenario.scenario_family,
        definition: { ...scenario.definition, alternate: true, is_synthetic: true },
        generator_version: GENERATOR_VERSION,
      }).onConflictDoUpdate({ target: simCampaigns.id, set: { definition: { ...scenario.definition, alternate: true, is_synthetic: true }, generator_version: GENERATOR_VERSION } });
    }
    for (const variant of variants) {
      const [created] = await tx.insert(cases).values({
        id: variant.case_id,
        source: "sim",
        is_synthetic: true,
        status: "ready",
        raw_text: variant.raw_text,
        summary: variant.summary,
        tactic_profile: variant.tactic_profile,
        scenario_family: variant.scenario_family,
      }).onConflictDoNothing({ target: cases.id }).returning({ id: cases.id });
      if (!created) {
        // A new case, entities and lineage are always inserted in one transaction.
        // On replay, never append regenerated identifiers to a historical case.
        const [existing] = await tx.select({ source: cases.source, is_synthetic: cases.is_synthetic })
          .from(cases).where(eq(cases.id, variant.case_id)).for("update");
        const lineage = await tx.select().from(simVariants).where(eq(simVariants.case_id, variant.case_id));
        if (!existing || existing.source !== "sim" || !existing.is_synthetic || lineage.length !== 1) {
          throw new Error("Simulator case collision or missing/ambiguous lineage: " + variant.case_id);
        }
        const prior = lineage[0];
        if (prior.id !== variant.id || prior.campaign_id !== variant.campaign_id ||
          prior.seed !== variant.seed || prior.variant_type !== variant.variant_type ||
          prior.generator_version !== variant.generator_version) {
          throw new Error("Simulator lineage mismatch: " + variant.case_id);
        }
        unchanged++;
        continue;
      }
      for (const entity of variant.entities) {
        await tx.insert(entities).values({
          id: generateDeterministicUuid(variant.case_id, `${entity.type}:${entity.value_normalized}`),
          case_id: variant.case_id,
          type: entity.type,
          value_normalized: entity.value_normalized,
          value_masked: entity.value_normalized,
          needs_confirmation: false,
          confirmed_by: "analyst",
          lookup_eligible: false,
        });
      }
      await tx.insert(simVariants).values({
        id: variant.id,
        case_id: variant.case_id,
        campaign_id: variant.campaign_id,
        variant_type: variant.variant_type,
        seed: variant.seed,
        generator_version: variant.generator_version,
      });
      inserted++;
    }
    return { inserted, unchanged };
  });
}
