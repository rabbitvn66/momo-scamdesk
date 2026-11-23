import { db } from "../client";
import { ownerActionPackages } from "../schema";
import { eq, desc } from "drizzle-orm";

/**
 * @file packages.ts
 * @description Truy vấn các bản nháp gói đề nghị hành động (owner_action_packages).
 */

export async function getPackagesByCaseId(caseId: string) {
  return await db
    .select()
    .from(ownerActionPackages)
    .where(eq(ownerActionPackages.case_id, caseId))
    .orderBy(desc(ownerActionPackages.created_at));
}
