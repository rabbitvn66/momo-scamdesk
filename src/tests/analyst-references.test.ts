import { describe, expect, it } from "vitest";
import { caseReference, parseShortReference, auditTargetReference } from "@/lib/analyst/references";
describe("display references", () => {
  it("uses the same last eight digits in the display and search parser", () => {
    const code = caseReference("c0000000-0000-0000-0000-000000000210");
    expect(code).toBe("HS-00000210");
    expect(parseShortReference(code)).toEqual({ prefix: "HS", suffix: "00000210" });
  });
  it("distinguishes non-case objects", () => {
    expect(auditTargetReference("owner_action_package", "c0000000-0000-0000-0000-000000000210")).toBe("GD-00000210");
    expect(parseShortReference("HS-%%")).toBeNull();
  });
});
