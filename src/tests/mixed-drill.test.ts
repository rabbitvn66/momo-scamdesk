import { describe, expect, it } from "vitest";
import demoCases from "../../data/seed/cases.demo.json";
import { MixedInputSchema, DetectionSchema } from "@/lib/sim/mixed-drill-schema";
import { classifyDetection } from "@/lib/sim/mixed-drill";

const reference = demoCases[0].tactic_profile;
const report = demoCases[1].raw_text;

describe("isolated mixed drill boundaries", () => {
  it("accepts an approved synthetic report and rejects non-synthetic or external links", () => {
    const input = { kind: "scam_report", is_synthetic: true, raw_text: report, reference_profile: reference };
    expect(MixedInputSchema.safeParse(input).success).toBe(true);
    expect(MixedInputSchema.safeParse({ ...input, is_synthetic: false }).success).toBe(false);
    expect(MixedInputSchema.safeParse({ ...input, raw_text: "DEMO dữ liệu tại https://real-bank.test ngoài phạm vi nội bộ." }).success).toBe(false);
  });

  it("keeps unavailable extraction inconclusive instead of fabricating a miss", () => {
    const detection = DetectionSchema.parse({ execution: "done", detected: false, severity: "low",
      summary: "Chưa thể trích xuất", evidence: [], ai_status: "fallback", ai_reason: "extraction_unavailable",
      engine: "case_extraction", evaluation_status: "inconclusive", duration_ms: 1 });
    expect(classifyDetection("positive", detection)).toBe("inconclusive");
  });
});
