import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { SCENARIOS, generateVariantsFromScenario } from "../sim/variants";

const VariantRefSchema = z.object({
  scenario_id: z.enum(["sim_police_v1", "sim_job_v1", "sim_receipt_v1"]),
  variant_type: z.enum(["base", "hard_positive", "hard_negative", "easy_negative"]),
  seed: z.number().int().min(0).max(2),
});
export const EvalPairSchema = z.object({
  pair_id: z.string().min(1),
  case_a: VariantRefSchema,
  case_b: VariantRefSchema,
  label: z.enum(["same_campaign", "different_campaign", "uncertain"]),
  pair_type: z.enum(["hard_positive", "hard_negative", "easy_negative"]),
  split: z.enum(["dev", "holdout"]),
  labeled_by: z.string().min(1),
  labeled_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dataset_version: z.string().min(1),
  notes: z.string(),
});
export type EvalPair = z.infer<typeof EvalPairSchema>;
export type VariantRef = z.infer<typeof VariantRefSchema>;

export function resolveVariant(ref: VariantRef) {
  const scenario = SCENARIOS.find((item) => item.id === ref.scenario_id);
  if (!scenario) throw new Error(`Unknown scenario ${ref.scenario_id}`);
  const variant = generateVariantsFromScenario(scenario.id).find((item) => item.variant_type === ref.variant_type && item.seed === ref.seed);
  if (!variant) throw new Error(`Missing variant ${JSON.stringify(ref)}`);
  return variant;
}

export function loadEvalPairs(split: "dev" | "holdout"): EvalPair[] {
  const filePath = path.join(process.cwd(), `data/eval/pairs.${split}.json`);
  const pairs = z.array(EvalPairSchema).parse(JSON.parse(fs.readFileSync(filePath, "utf-8")));
  if (pairs.some((pair) => pair.split !== split)) throw new Error(`Wrong split in ${filePath}`);
  if (new Set(pairs.map((pair) => pair.pair_id)).size !== pairs.length) throw new Error(`Duplicate pair ID in ${filePath}`);
  return pairs;
}
