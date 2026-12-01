/**
 * @file metrics.ts
 * @description Tính toán ma trận nhầm lẫn (Confusion Matrix) và chỉ số Precision, Recall, F1 (W13).
 */

export interface MetricSummary {
  precision: number;
  recall: number;
  f1: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
}

export function computeConfusionMetrics(predictions: Array<{ label: "same_campaign" | "different_campaign"; predicted: "same_campaign" | "different_campaign" }>): MetricSummary {
  let tp = 0, fp = 0, tn = 0, fn = 0;

  for (const item of predictions) {
    const isActualPositive = item.label === "same_campaign";
    const isPredPositive = item.predicted === "same_campaign";

    if (isActualPositive && isPredPositive) tp++;
    else if (!isActualPositive && isPredPositive) fp++;
    else if (!isActualPositive && !isPredPositive) tn++;
    else if (isActualPositive && !isPredPositive) fn++;
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return { precision, recall, f1, tp, fp, tn, fn };
}
