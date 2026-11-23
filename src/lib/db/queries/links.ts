import { db } from "../client";
import { caseLinks } from "../schema";
import { or, eq, desc } from "drizzle-orm";

/**
 * @file links.ts
 * @description Truy vấn và thao tác liên kết giữa các ca (bảng case_links).
 */

export async function getLinksForCase(caseId: string) {
  return await db
    .select()
    .from(caseLinks)
    .where(or(eq(caseLinks.case_a, caseId), eq(caseLinks.case_b, caseId)))
    .orderBy(desc(caseLinks.score));
}
