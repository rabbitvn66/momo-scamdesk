import { db } from "../client";
import { entities } from "../schema";
import { eq } from "drizzle-orm";

/**
 * @file entities.ts
 * @description Truy vấn và thao tác các định danh (tài khoản, số điện thoại, domain) của ca.
 */

export async function getEntitiesByCaseId(caseId: string) {
  return await db.select().from(entities).where(eq(entities.case_id, caseId));
}
