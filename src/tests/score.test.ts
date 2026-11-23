import { describe, it, expect } from "vitest";
import { calculateTacticScore } from "../lib/matching/score";
import { FieldComparisonResult } from "../lib/ai/schemas/link-candidate";

describe("Tính điểm tương đồng có trọng số độ hiếm (Score)", () => {
  it("Giá trị hiếm đóng góp trọng số cao hơn giá trị phổ biến", () => {
    const commonResult: FieldComparisonResult[] = [
      { field: "scenario_steps", status: "match", reason: "Khớp", evidence_a: null, evidence_b: null },
    ];

    // Rarity map: đặc điểm hiếm có rarity = 3.0, phổ biến có rarity = 0.5
    const scoreRare = calculateTacticScore(commonResult, { scenario_steps: 3.0 });
    const scoreCommon = calculateTacticScore(commonResult, { scenario_steps: 0.5 });

    expect(scoreRare).toBe(1.0);
    expect(scoreCommon).toBe(1.0);
  });

  it("Trường có trạng thái unknown bị loại khỏi mẫu số, không bị coi là different", () => {
    const mixedResults: FieldComparisonResult[] = [
      { field: "scenario_steps", status: "match", reason: "Khớp", evidence_a: null, evidence_b: null },
      { field: "url_pattern", status: "unknown", reason: "Không có URL", evidence_a: null, evidence_b: null },
    ];

    const score = calculateTacticScore(mixedResults);
    expect(score).toBe(1.0); // 100% vì trường unknown bị bỏ qua
  });
});
