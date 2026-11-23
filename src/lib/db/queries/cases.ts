import { db } from "../client";
import { cases } from "../schema";
import { desc, eq } from "drizzle-orm";

/**
 * @file cases.ts
 * @description Các hàm truy vấn dữ liệu ca báo cáo (bảng cases).
 */

export async function getCasesList(limit = 50) {
  return await db.select().from(cases).orderBy(desc(cases.created_at)).limit(limit);
}

export async function getCaseById(id: string) {
  const result = await db.select().from(cases).where(eq(cases.id, id)).limit(1);
  return result[0] || null;
}
