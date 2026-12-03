import type { DefenseFixture } from "./fixtures-schema";
import type { DefenseResult } from "./model";

export function classify(truth: DefenseFixture["expected"]["truth"], level: "low" | "medium" | "high"): DefenseResult["classification"] {
  if (truth === "inconclusive") return "inconclusive";
  const positive = level !== "low";
  return truth === "positive" ? (positive ? "TP" : "FN") : (positive ? "FP" : "TN");
}

export function evaluate(fixture: DefenseFixture, actual: NonNullable<DefenseResult["actual"]>, fallback: boolean) {
  const codes = new Set(actual.signals.map(signal => signal.code));
  const missing = fixture.expected.signals.filter(code => !codes.has(code));
  const extra = [...codes].filter(code => !fixture.expected.signals.includes(code));
  const status: DefenseResult["status"] = fallback ? "degraded"
    : fixture.expected.truth === "inconclusive" ? "inconclusive"
      : fixture.expected.levels.includes(actual.level) && missing.length === 0 ? "pass" : "fail";
  return { status, classification: fallback ? "inconclusive" as const : classify(fixture.expected.truth, actual.level), missing_signals: missing, extra_signals: extra };
}

export function summarize(results: readonly DefenseResult[]) {
  const matrix = { TP: 0, TN: 0, FP: 0, FN: 0, inconclusive: 0, error: 0 };
  const verdicts = { pass: 0, fail: 0, inconclusive: 0, error: 0, degraded: 0 };
  for (const result of results) { matrix[result.classification] += 1; verdicts[result.status] += 1; }
  const rate = (numerator: number, denominator: number) => ({ numerator, denominator, value: denominator ? numerator / denominator : null });
  return { matrix, verdicts, total: results.length,
    detection: rate(matrix.TP, matrix.TP + matrix.FN), misses: rate(matrix.FN, matrix.TP + matrix.FN),
    false_positives: rate(matrix.FP, matrix.FP + matrix.TN),
    ai_failures: results.filter(result => result.ai_status === "fallback" || result.ai_status === "timeout").length,
  };
}
