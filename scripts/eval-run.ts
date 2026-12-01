/**
 * @file eval-run.ts
 * @description Script chạy bộ đánh giá mô hình và thuật toán matching (W13).
 * Chạy lệnh: `pnpm eval:run`
 * 
 * Nhiệm vụ:
 * 1. Đọc tập cặp đánh giá từ data/eval/pairs.dev.json hoặc pairs.holdout.json
 * 2. Chạy thuật toán matching (lib/matching/pipeline.ts)
 * 3. Tính ma trận nhầm lẫn: precision, recall, f1_score
 * 4. So sánh với baseline chỉ-khớp-định-danh
 * 5. Xuất kết quả ra `reports/eval-results.json`
 */

import fs from "node:fs";
import path from "node:path";
import { loadEvalPairs, resolveVariant } from "../src/lib/eval/pairs";
import { computeConfusionMetrics } from "../src/lib/eval/metrics";
import { runPairMatchingStage } from "../src/lib/matching/pipeline";
import { MATCHING_CONFIG_V1 } from "../src/lib/matching/config";
import { getCaseById } from "../src/lib/db/queries/cases";
import { getEntitiesByCaseId } from "../src/lib/db/queries/entities";
import { TacticProfileSchema } from "../src/lib/ai/schemas/tactic-profile";

export async function runEvaluation(): Promise<void> {
  const outputPath = path.join(process.cwd(), "reports/eval-results.json");
  if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
  const pairs = loadEvalPairs("holdout");
  const evaluated = [];
  let excludedUncertain = 0;
  for (const pair of pairs) {
    if (pair.label === "uncertain") {
      excludedUncertain++;
      continue;
    }
    const a = resolveVariant(pair.case_a);
    const b = resolveVariant(pair.case_b);
    const [rowA, rowB, entitiesA, entitiesB] = await Promise.all([
      getCaseById(a.case_id), getCaseById(b.case_id), getEntitiesByCaseId(a.case_id), getEntitiesByCaseId(b.case_id),
    ]);
    if (!rowA || !rowB || !rowA.is_synthetic || !rowB.is_synthetic) {
      throw new Error(`Thiếu ca synthetic cho ${pair.pair_id}; chạy npm run sim:variants trước.`);
    }
    const comparison = await runPairMatchingStage(TacticProfileSchema.parse(rowA.tactic_profile), TacticProfileSchema.parse(rowB.tactic_profile));
    if (!comparison) throw new Error(`LLM degraded/quota ở ${pair.pair_id}; không ghi ma trận chưa đủ kết quả.`);
    const sharedIdentifiers = entitiesA.some((ea) => entitiesB.some((eb) => ea.type === eb.type && ea.value_normalized === eb.value_normalized));
    const predicted = comparison.score >= MATCHING_CONFIG_V1.t_suspect ? "same_campaign" as const : "different_campaign" as const;
    const baselinePredicted = sharedIdentifiers ? "same_campaign" as const : "different_campaign" as const;
    evaluated.push({
      pair_id: pair.pair_id,
      pair_type: pair.pair_type,
      label: pair.label,
      predicted,
      baseline_predicted: baselinePredicted,
      score: comparison.score,
      shared_indicators: sharedIdentifiers,
      field_results: comparison.fieldResults,
      counter_evidence: comparison.counterEvidence,
      error_reason: predicted === pair.label ? null : comparison.fieldResults.filter((field) => field.status === (pair.label === "same_campaign" ? "different" : "match")).map((field) => `${field.field}: ${field.reason}`).join("; ") || "Không có trường phân biệt đủ rõ ở ngưỡng hiện tại",
    });
  }
  const metrics = computeConfusionMetrics(evaluated);
  const baseline = computeConfusionMetrics(evaluated.map((pair) => ({ label: pair.label, predicted: pair.baseline_predicted })));
  const result = {
    status: "completed",
    evaluated_at: new Date().toISOString(),
    dataset_version: pairs[0]?.dataset_version ?? "unknown",
    split: "holdout",
    total_pairs: pairs.length,
    evaluated_pairs: evaluated.length,
    excluded_uncertain: excludedUncertain,
    threshold: MATCHING_CONFIG_V1.t_suspect,
    config_version: MATCHING_CONFIG_V1.version,
    method: "real pair comparison stage (enum comparison, Gemini free-text comparison, rarity-weighted code score); retrieval K not measured",
    metrics,
    baseline_exact_match_only: baseline,
    false_cases: evaluated.filter((pair) => pair.label !== pair.predicted),
    pairs: evaluated,
  };
  fs.mkdirSync(path.join(process.cwd(), "reports"), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(result, null, 2) + "\n");
  process.stdout.write(`Holdout n=${evaluated.length}, uncertain loại=${excludedUncertain}, t_suspect=${result.threshold}\nTP=${metrics.tp} FP=${metrics.fp} FN=${metrics.fn} TN=${metrics.tn}\nBaseline định danh: TP=${baseline.tp} FP=${baseline.fp} FN=${baseline.fn} TN=${baseline.tn}\nCa sai: ${result.false_cases.map((item) => `${item.pair_id}: ${item.error_reason}`).join(" | ") || "không có"}\n`);
}

if (require.main === module) {
  runEvaluation().then(() => process.exit(0)).catch((error: unknown) => {
    process.stderr.write(`Đánh giá chưa chạy đủ: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  });
}
