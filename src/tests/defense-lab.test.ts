import { describe, expect, it } from "vitest";
import { DEFENSE_FIXTURES } from "@/lib/defense-lab/fixtures";
import { FixtureSetSchema } from "@/lib/defense-lab/fixtures-schema";
import { classify, evaluate, summarize } from "@/lib/defense-lab/evaluate";
import { compareRuns } from "@/lib/defense-lab/compare";
import { errorResult, ruleAssessment } from "@/lib/defense-lab/runner";
import { configHash, digest, ENGINE_VERSION, fixtureSetHash } from "@/lib/defense-lab/identity";
import { transitionProposal } from "@/lib/defense-lab/proposals";
import { claimFixture, finishFixture } from "@/lib/defense-lab/lifecycle";
import type { DefenseRun, DefenseProposal } from "@/lib/defense-lab/model";

const first = DEFENSE_FIXTURES[0];
const runId = "11111111-1111-4111-8111-111111111111";
const retestId = "22222222-2222-4222-8222-222222222222";
const claim = "33333333-3333-4333-8333-333333333333";
const now = "2026-12-03T01:00:00.000Z";
function result(status: "pass" | "fail", classification: "TP" | "FN" = "TP") {
  return { ...errorResult(first, "DEMO"), status, classification, error: null, actual: { level: "high" as const, score: 90, signals: [] } };
}
function run(): DefenseRun {
  return { id: runId, created_by: "DEMO-admin", created_at: now, mode: "rules", config_hash: configHash("rules"),
    fixture_set_hash: fixtureSetHash([first]), engine_version: ENGINE_VERSION, fixture_ids: [first.id], fixture_snapshots: [first], results: [result("fail", "FN")],
    active: null, history: [], is_synthetic: true };
}
function proposal(): DefenseProposal {
  return { id: claim, run_id: runId, fixture_id: first.id, created_at: now, status: "open", impact: "high", kind: "rule_review",
    hypothesis: "Giả thuyết DEMO cần kiểm tra thêm.", recommendation: "Rà soát tín hiệu DEMO và thêm regression.", evidence: result("fail", "FN"),
    retest_id: null, review_note: null, history: [{ action: "open", admin_id: "DEMO-admin", at: now }], is_synthetic: true };
}

describe("defense fixtures and ground truth", () => {
  it("validates 36 unique versioned fixtures across ten groups before execution", () => {
    expect(FixtureSetSchema.parse(DEFENSE_FIXTURES)).toHaveLength(36);
    expect(new Set(DEFENSE_FIXTURES.map(fixture => fixture.id)).size).toBe(36);
    expect(new Set(DEFENSE_FIXTURES.map(fixture => fixture.group)).size).toBe(10);
    expect(DEFENSE_FIXTURES.filter(fixture => fixture.expected.truth === "positive")).toHaveLength(20);
    expect(DEFENSE_FIXTURES.filter(fixture => fixture.expected.truth === "negative")).toHaveLength(10);
    expect(DEFENSE_FIXTURES.filter(fixture => fixture.expected.truth === "inconclusive")).toHaveLength(6);
    expect(FixtureSetSchema.safeParse([first, first]).success).toBe(false);
    expect(FixtureSetSchema.safeParse([{ ...first, input: { ...first.input, recipient: "REAL" } }]).success).toBe(false);
  });
  it("keeps the fingerprint sensitive to input, expected labels and versions", () => {
    expect(digest(first)).not.toBe(digest({ ...first, expected: { ...first.expected, signals: [] } }));
  });
});

describe("honest classification and denominators", () => {
  it.each([["positive", "high", "TP"], ["positive", "low", "FN"], ["negative", "medium", "FP"], ["negative", "low", "TN"], ["inconclusive", "high", "inconclusive"]] as const)("classifies %s/%s as %s", (truth, level, expected) => {
    expect(classify(truth, level)).toBe(expected);
  });
  it("does not turn a TP with missing expected signals into test PASS", () => {
    expect(evaluate(first, { level: "high", score: 90, signals: [] }, false)).toMatchObject({ status: "fail", classification: "TP" });
  });
  it("excludes fallback, unknown and execution errors from binary denominators", () => {
    const base = result("pass");
    const rows = [base, { ...base, classification: "TN" as const }, { ...base, classification: "FP" as const }, { ...base, classification: "FN" as const },
      { ...base, ...evaluate(first, ruleAssessment(first), true), ai_status: "fallback" as const }, errorResult(first, "DEMO")];
    const stats = summarize(rows);
    expect(stats.matrix).toEqual({ TP: 1, TN: 1, FP: 1, FN: 1, inconclusive: 1, error: 1 });
    expect(stats.detection).toEqual({ numerator: 1, denominator: 2, value: 0.5 });
    expect(stats.false_positives.denominator).toBe(2);
    expect(stats.ai_failures).toBe(1);
    expect(summarize([]).detection).toEqual({ numerator: 0, denominator: 0, value: null });
  });
});

describe("compatible comparisons and proposal review", () => {
  it("compares compatible runs and refuses changed mode, config or fixture manifest", () => {
    const before = run(), after = { ...run(), id: retestId, results: [result("pass")] };
    expect(compareRuns(before, after)).toMatchObject({ compatible: true, improved: 1, regressed: 0, false_negative_delta: -1 });
    expect(compareRuns(after, before)).toMatchObject({ compatible: true, regressed: 1 });
    for (const change of [{ mode: "ai" as const }, { config_hash: "different" }, { fixture_set_hash: "changed" }])
      expect(compareRuns(before, { ...after, ...change }).compatible).toBe(false);
    expect(compareRuns(before, { ...after, results: [] })).toMatchObject({ excluded: 1 });
    expect(compareRuns(before, before).compatible).toBe(false);
    expect(compareRuns({ ...before, results: [{ ...result("fail"), classification: "FP" }] }, { ...after, results: [] }))
      .toMatchObject({ compared: 0, false_positive_delta: 0 });
  });
  it("requires human review and a new compatible passing retest for verified", () => {
    const baseline = run();
    const options = { admin: "DEMO-reviewer", now, note: "Đã xem bằng chứng synthetic.", baseline };
    expect(() => transitionProposal(proposal(), { ...options, next: "accepted" })).toThrow();
    const reviewed = transitionProposal(proposal(), { ...options, next: "reviewed" });
    expect(reviewed.review_note).toBe(options.note);
    expect(reviewed.history.at(-1)).not.toHaveProperty("note");
    const accepted = transitionProposal(reviewed, { ...options, next: "accepted" });
    expect(() => transitionProposal(accepted, { ...options, next: "verified" })).toThrow();
    const retest = { ...run(), id: retestId, created_at: "2026-12-03T01:01:00.000Z", results: [result("pass")] };
    expect(transitionProposal(accepted, { ...options, next: "verified", retest }).status).toBe("verified");
    for (const changed of [{ ...retest, mode: "ai" as const }, { ...retest, created_at: "2026-12-02T00:00:00.000Z" },
      { ...retest, results: [{ ...result("pass"), ai_status: "fallback" as const }] }])
      expect(() => transitionProposal(accepted, { ...options, next: "verified", retest: changed })).toThrow();
  });
  it("claims once, recovers interrupted work without rerunning AI, and rejects late completion", () => {
    const initial = { ...run(), results: [] };
    const claimed = claimFixture(initial, first.id, claim, "DEMO-admin", now);
    expect(() => claimFixture(claimed, first.id, retestId, "DEMO-admin", now)).toThrow();
    const expired = claimFixture(claimed, first.id, retestId, "DEMO-admin", "2026-12-03T01:02:00.000Z");
    expect(expired.results[0]).toMatchObject({ status: "error", ai_reason: "interrupted" });
    expect(expired.active).toBeNull();
    expect(() => finishFixture(expired, claim, result("pass"), "DEMO-admin", now)).toThrow();
    expect(finishFixture(claimed, claim, result("pass"), "DEMO-admin", now).active).toBeNull();
  });
});
