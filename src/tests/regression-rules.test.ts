import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { runRuleRegression } from "../../scripts/regression-rules";

describe("deterministic rule regression", () => {
  it("does not exceed the recorded mismatch baseline", () => {
    const baseline = JSON.parse(readFileSync("data/eval/regression-baseline.json", "utf8")) as Record<string, number | string>;
    const result = runRuleRegression();
    expect(result.precheck.mismatches.length).toBeLessThanOrEqual(Number(baseline.precheck_mismatches));
    expect(result.url.mismatches.length).toBeLessThanOrEqual(Number(baseline.url_mismatches));
    expect(result.security.mismatches.length).toBeLessThanOrEqual(Number(baseline.security_mismatches));
  });
});
