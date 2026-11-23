import { describe, it, expect } from "vitest";
import { TacticProfileSchema } from "../lib/ai/schemas/tactic-profile";

describe("Validate Schema Zod cho Tactic Profile", () => {
  it("Đầu ra không đúng định dạng schema Zod bị từ chối", () => {
    const invalidData = {
      attack_vector: "call", // Thiếu cấu trúc Field (provenance, level, evidence)
    };

    const parseResult = TacticProfileSchema.safeParse(invalidData);
    expect(parseResult.success).toBe(false);
  });
});
