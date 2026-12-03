import { describe, expect, it } from "vitest";
import { SCENARIOS, generateVariantsFromScenario } from "../lib/sim/variants";
import { isSyntheticIdentifier } from "../lib/seed/loader";

describe("generateVariantsFromScenario", () => {
  it("generates repeatable labeled synthetic variants for every family", () => {
    for (const scenario of SCENARIOS) {
      const variants = generateVariantsFromScenario(scenario.id, 2);
      expect(variants).toHaveLength(7);
      expect(variants.map((item) => item.variant_type)).toEqual([
        "base", "hard_positive", "hard_positive", "hard_negative", "hard_negative", "easy_negative", "easy_negative",
      ]);
      expect(generateVariantsFromScenario(scenario.id, 2)).toEqual(variants);
      for (const variant of variants) {
        expect(variant.is_synthetic).toBe(true);
        expect(variant.generator_version).toBeTruthy();
        expect(variant.campaign_id).toBeTruthy();
        expect(variant.entities.every((entity) => isSyntheticIdentifier(entity.type, entity.value_normalized))).toBe(true);
        expect(variant.raw_text).toContain("DEMO-");
        expect(variant.raw_text).toContain(".example");
        expect(variant.summary).toBeTruthy();
        for (const forbidden of [
          "[Mô phỏng]",
          "hard_positive",
          "hard_negative",
          "easy_negative",
          "HARD_POSITIVE",
          "HARD_NEGATIVE",
          "EASY_NEGATIVE",
          "investment_or_job",
          "police_impersonation",
          "fake_receipt",
        ]) {
          expect(variant.summary).not.toContain(forbidden);
          expect(variant.raw_text).not.toContain(forbidden);
          expect(variant.entities.some((e) => e.value_normalized.includes(forbidden))).toBe(false);
        }
      }
      const base = variants[0];
      expect(variants.filter((item) => item.variant_type === "hard_positive").every((item) => item.campaign_id === base.campaign_id)).toBe(true);
      expect(variants.filter((item) => item.variant_type === "hard_negative").every((item) => item.campaign_id !== base.campaign_id && item.scenario_family === base.scenario_family)).toBe(true);
      expect(variants.filter((item) => item.variant_type === "easy_negative").every((item) => item.scenario_family !== base.scenario_family)).toBe(true);
    }
  });
});
