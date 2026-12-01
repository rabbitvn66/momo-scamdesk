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

export async function saveSimVariants(variants: SimVariant[]): Promise<void> {
  await db.transaction(async (tx) => {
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
      await tx.insert(cases).values({
        id: variant.case_id,
        source: "sim",
        is_synthetic: true,
        status: "ready",
        raw_text: variant.raw_text,
        summary: `[Mô phỏng] ${variant.scenario_family} / ${variant.variant_type}`,
        tactic_profile: variant.tactic_profile,
        scenario_family: variant.scenario_family,
      }).onConflictDoNothing();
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
        }).onConflictDoNothing();
      }
      await tx.insert(simVariants).values({
        id: variant.id,
        case_id: variant.case_id,
        campaign_id: variant.campaign_id,
        variant_type: variant.variant_type,
        seed: variant.seed,
        generator_version: variant.generator_version,
      }).onConflictDoNothing();
    }
  });
}
