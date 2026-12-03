import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/ai/adapter", () => ({ generateStructured: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ db: new Proxy({}, { get() { throw new Error("Lab must not access business DB"); } }) }));
import { generateStructured } from "@/lib/ai/adapter";
import { runFixture, ruleAssessment } from "@/lib/defense-lab/runner";
import { DEFENSE_FIXTURES } from "@/lib/defense-lab/fixtures";
import { scorePrecheck } from "@/lib/precheck/score";

afterEach(() => vi.resetAllMocks());
describe("defense runner integration", () => {
  it("runs the full rule suite without AI, business DB writes or network", async () => {
    const network = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("No network allowed"));
    try {
      const results = await Promise.all(DEFENSE_FIXTURES.map(fixture => runFixture(fixture, "rules")));
      expect(results).toHaveLength(36);
      expect(results.every(result => result.status !== "error")).toBe(true);
      expect(results.some(result => result.status === "fail")).toBe(true); // Honest gaps are retained.
      expect(generateStructured).not.toHaveBeenCalled();
      expect(network).not.toHaveBeenCalled();
      const fixture = DEFENSE_FIXTURES[0];
      expect(ruleAssessment(fixture)).toEqual(scorePrecheck(fixture.input,
        { available: true, matched: false }, [], { available: true, matched: false }));
    } finally { network.mockRestore(); }
  });
  it("sends only production evaluation data, never ground truth, to the adapter", async () => {
    vi.mocked(generateStructured).mockResolvedValue({ success: true, data: { explanation_vi: "Hãy dừng lại và kiểm tra qua kênh độc lập.", scenario_family: null, extra_signals: [] }, cached: true, degraded: false });
    const fixture = { ...DEFENSE_FIXTURES[0], expected: { ...DEFENSE_FIXTURES[0].expected, rationale: "SENTINEL-PRIVATE-GROUND-TRUTH" } };
    const result = await runFixture(fixture, "ai");
    expect(result.ai_status).toBe("cached");
    const request = vi.mocked(generateStructured).mock.calls[0][0];
    expect(request.input).toContain(fixture.input.memo);
    expect(JSON.stringify(request)).not.toContain("SENTINEL-PRIVATE-GROUND-TRUTH");
    expect(request).not.toHaveProperty("expected");
    expect(request.input).not.toContain(fixture.id);
    expect(request.cacheKey).toMatch(/^defense-lab:/);
  });
  it.each(["timeout", "quota", "invalid_output", "provider_error"] as const)("does not report fallback %s as PASS or successful AI", async reason => {
    vi.mocked(generateStructured).mockResolvedValue({ success: false, data: null, degraded: true, reason, error: "DEMO-private-provider" });
    const result = await runFixture(DEFENSE_FIXTURES[0], "ai");
    expect(result.status).toBe("degraded");
    expect(result.classification).toBe("inconclusive");
    expect(result.ai_status).toBe(reason === "timeout" ? "timeout" : "fallback");
    expect(JSON.stringify(result)).not.toContain("DEMO-private-provider");
  });
  it("records unsafe explanation replacement as fallback even when production can retain the risk score", async () => {
    vi.mocked(generateStructured).mockResolvedValue({ success: true, data: { explanation_vi: "https://unsafe.example/DEMO", scenario_family: null, extra_signals: [] }, cached: false, degraded: false });
    expect(await runFixture(DEFENSE_FIXTURES[0], "ai")).toMatchObject({ status: "degraded", ai_status: "fallback", ai_reason: "unsafe_explanation" });
  });
  it("bounds execution time and records exceptions as errors", async () => {
    vi.mocked(generateStructured).mockImplementation(() => new Promise(() => {}));
    expect(await runFixture(DEFENSE_FIXTURES[0], "ai", 5)).toMatchObject({ status: "error", ai_status: "timeout" });
    vi.mocked(generateStructured).mockRejectedValue(new Error("DEMO-private"));
    const result = await runFixture(DEFENSE_FIXTURES[0], "ai");
    expect(result.status).toBe("error");
    expect(result.ai_status).toBe("fallback");
    expect(JSON.stringify(result)).not.toContain("DEMO-private");
  });
});
