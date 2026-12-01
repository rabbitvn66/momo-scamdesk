import { describe, expect, it } from "vitest";
import { computeConfusionMetrics } from "../lib/eval/metrics";

describe("computeConfusionMetrics", () => {
  it("counts all four outcomes and derives ratios", () => {
    const result = computeConfusionMetrics([
      { label: "same_campaign", predicted: "same_campaign" },
      { label: "same_campaign", predicted: "different_campaign" },
      { label: "different_campaign", predicted: "same_campaign" },
      { label: "different_campaign", predicted: "different_campaign" },
    ]);
    expect(result).toEqual({ tp: 1, fp: 1, tn: 1, fn: 1, precision: 0.5, recall: 0.5, f1: 0.5 });
  });

  it("avoids division by zero", () => {
    expect(computeConfusionMetrics([])).toEqual({ tp: 0, fp: 0, tn: 0, fn: 0, precision: 0, recall: 0, f1: 0 });
  });
});
