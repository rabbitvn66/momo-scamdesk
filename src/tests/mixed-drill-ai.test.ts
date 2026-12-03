import { beforeEach, describe, expect, it, vi } from "vitest";
import demoCases from "../../data/seed/cases.demo.json";
import { DEFENSE_FIXTURES } from "@/lib/defense-lab/fixtures";
import { ruleAssessment } from "@/lib/defense-lab/runner";
import { explainPrecheck } from "@/lib/precheck/explain";

vi.mock("@/lib/ai/adapter", () => ({ generateStructured: vi.fn() }));
import { generateStructured } from "@/lib/ai/adapter";
import { evaluateMixedInput } from "@/lib/sim/mixed-drill";
import { CaseExtractionResultSchema } from "@/lib/ai/schemas/extraction";

const generate = vi.mocked(generateStructured);
const reference = demoCases[0];
const report = demoCases[1];
const input = { kind: "scam_report", is_synthetic: true, raw_text: report.raw_text,
  reference_profile: reference.tactic_profile };
const extraction = CaseExtractionResultSchema.parse({ summary: "DEMO báo cáo thử nghiệm", amount_vnd: null,
  transaction_time: null, entities: [], tactic_profile: report.tactic_profile });

beforeEach(() => generate.mockReset());

describe("mixed drill AI stages", () => {
  it.each(["quota", "timeout", "invalid_output", "provider_error"] as const)(
    "keeps extraction %s separate and inconclusive", async reason => {
      generate.mockResolvedValueOnce({ success: false, data: null, degraded: true, reason, error: reason });
      const result = await evaluateMixedInput(input, `test:${reason}`);
      expect(result.ai_steps).toEqual({ extraction: reason, comparison: "not_requested" });
      expect(result.evaluation_status).toBe("inconclusive");
      expect(result.detected).toBe(false);
      expect(generate).toHaveBeenCalledTimes(1);
    }
  );

  it.each(["quota", "timeout", "invalid_output", "provider_error"] as const)(
    "retains extraction result if comparison returns %s", async reason => {
      generate.mockResolvedValueOnce({ success: true, data: extraction, cached: false, degraded: false });
      generate.mockResolvedValueOnce({ success: false, data: null, degraded: true, reason, error: reason });
      const onCheckpoint = vi.fn(async () => {});
      const result = await evaluateMixedInput(input, `compare:${reason}`, { onCheckpoint });
      expect(onCheckpoint).toHaveBeenCalledTimes(1);
      expect(result.ai_steps).toEqual({ extraction: "success", comparison: reason });
      expect(result.ai_status).toBe(reason === "timeout" ? "timeout" : "fallback");
      expect(result.evaluation_status).toBe("inconclusive");
      expect(result.detected).toBe(false);
      expect(generate).toHaveBeenCalledTimes(2);
      expect(generate.mock.calls.every(([options]) => Number(options.timeoutMs) <= 12_000)).toBe(true);
    }
  );

  it("resumes from a saved extraction without calling it again", async () => {
    generate.mockResolvedValueOnce({ success: false, data: null, degraded: true, reason: "quota", error: "quota" });
    const result = await evaluateMixedInput(input, "resume", { checkpoint: { extraction: { result: extraction,
      status: "cached" } } });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(result.ai_steps).toEqual({ extraction: "cached", comparison: "quota" });
    expect(result.evaluation_status).toBe("inconclusive");
  });

  it("does not turn a high tactic score without source evidence into a detected link", async () => {
    const profile = structuredClone(reference.tactic_profile) as Record<string, unknown>;
    for (const value of Object.values(profile)) {
      if (value && typeof value === "object" && "evidence" in value) value.evidence = [];
    }
    const noEvidence = CaseExtractionResultSchema.parse({ ...extraction, tactic_profile: profile });
    generate.mockResolvedValueOnce({ success: true, cached: false, degraded: false, data: {
      field_results: ["scenario_steps", "distinctive_markers", "url_pattern", "impersonated_organization"].map(field => ({
        field, status: "match", reason: "Trùng cách diễn đạt", evidence_a: null, evidence_b: null,
      })), counter_evidence: [], summary_reason: "Tương tự về câu chữ",
    } });
    const result = await evaluateMixedInput(input, "same-tactic-no-link", { checkpoint: {
      extraction: { result: noEvidence, status: "success" },
    } });
    expect(result.detected).toBe(false);
    expect(result.tactic_similarity).toBe("insufficient_evidence");
    expect(result.evaluation_status).toBe("inconclusive");
  });

  it("keeps valid precheck signals when the explanation is rejected", async () => {
    const fixture = DEFENSE_FIXTURES.find(item => item.expected.truth === "negative");
    expect(fixture).toBeDefined();
    const response = { success: true as const, cached: false, degraded: false as const, data: {
      explanation_vi: "https://unsafe.example", scenario_family: null,
      extra_signals: ["urgency_pressure", "secrecy_request", "unusual_payment_instruction"],
    } };
    const normal = await explainPrecheck(fixture!.input, ruleAssessment(fixture!), { generateFn: async () => response });
    generate.mockResolvedValueOnce(response);
    const result = await evaluateMixedInput({ kind: "transfer_precheck", input: fixture!.input,
      intelligence: fixture!.intelligence }, "precheck:unsafe");
    expect(result.ai_status).toBe("fallback");
    expect(result.ai_reason).toBe("unsafe_explanation");
    expect(result.severity).toBe(normal.level);
    expect(result.detected).toBe(normal.level !== "low");
    expect(result.evidence).toContain("Nội dung lời nhắn có dấu hiệu hối thúc gấp gáp.");
  });
});
