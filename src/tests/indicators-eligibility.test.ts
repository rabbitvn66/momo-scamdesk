import { describe, expect, it } from "vitest";
import {
  MIN_DISTINCT_CASES,
  evaluateIndicatorEligibility,
} from "@/lib/indicators/eligibility";

describe("evaluateIndicatorEligibility", () => {
  it("trả về ok khi đủ mọi điều kiện và đạt biên MIN_DISTINCT_CASES", () => {
    expect(MIN_DISTINCT_CASES).toBe(2);
    const res = evaluateIndicatorEligibility({
      caseOutcome: "confirmed_scam",
      confirmedBy: "analyst",
      needsConfirmation: false,
      distinctCasesCount: 2,
      hasConfirmedLink: true,
    });
    expect(res).toEqual({ eligible: true, reason_code: "ok" });
  });

  it("loại nếu outcome khác confirmed_scam", () => {
    expect(
      evaluateIndicatorEligibility({
        caseOutcome: "not_scam",
        confirmedBy: "analyst",
        needsConfirmation: false,
        distinctCasesCount: 3,
        hasConfirmedLink: false,
      })
    ).toEqual({ eligible: false, reason_code: "case_not_confirmed_scam" });

    expect(
      evaluateIndicatorEligibility({
        caseOutcome: null,
        confirmedBy: "reporter",
        needsConfirmation: false,
        distinctCasesCount: 3,
        hasConfirmedLink: false,
      })
    ).toEqual({ eligible: false, reason_code: "case_not_confirmed_scam" });
  });

  it("loại nếu entity chưa được xác nhận (needs_confirmation=true hoặc confirmed_by=null)", () => {
    expect(
      evaluateIndicatorEligibility({
        caseOutcome: "confirmed_scam",
        confirmedBy: null,
        needsConfirmation: false,
        distinctCasesCount: 3,
        hasConfirmedLink: false,
      })
    ).toEqual({ eligible: false, reason_code: "entity_not_confirmed" });

    expect(
      evaluateIndicatorEligibility({
        caseOutcome: "confirmed_scam",
        confirmedBy: "reporter",
        needsConfirmation: true,
        distinctCasesCount: 3,
        hasConfirmedLink: false,
      })
    ).toEqual({ eligible: false, reason_code: "entity_not_confirmed" });
  });

  it("loại nếu số ca phân biệt < MIN_DISTINCT_CASES (1 ca -> không đủ)", () => {
    expect(
      evaluateIndicatorEligibility({
        caseOutcome: "confirmed_scam",
        confirmedBy: "analyst",
        needsConfirmation: false,
        distinctCasesCount: 1,
        hasConfirmedLink: false,
      })
    ).toEqual({ eligible: false, reason_code: "insufficient_cases" });
  });

  it("không công bố định danh khi hai ca trùng thủ đoạn nhưng chưa xác nhận liên kết", () => {
    expect(evaluateIndicatorEligibility({ caseOutcome: "confirmed_scam", confirmedBy: "analyst",
      needsConfirmation: false, distinctCasesCount: 2, hasConfirmedLink: false }))
      .toEqual({ eligible: false, reason_code: "link_not_confirmed" });
  });
});
