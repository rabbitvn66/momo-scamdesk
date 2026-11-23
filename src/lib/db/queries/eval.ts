import { db } from "../client";
import { evalPairs } from "../schema";
import { eq } from "drizzle-orm";

/**
 * @file eval.ts
 * @description Truy vấn tập đánh giá eval_pairs.
 */

export async function getEvalPairs(split: "dev" | "holdout") {
  return await db.select().from(evalPairs).where(eq(evalPairs.split, split));
}
