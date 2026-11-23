import { db } from "../client";
import { simCampaigns, simVariants } from "../schema";
import { eq } from "drizzle-orm";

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
