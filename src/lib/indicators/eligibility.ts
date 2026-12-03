export const MIN_DISTINCT_CASES = 2;

export type IndicatorEligibilityReason =
  | "ok"
  | "case_not_confirmed_scam"
  | "entity_not_confirmed"
  | "insufficient_cases"
  | "link_not_confirmed";

export interface IndicatorEligibilityInput {
  caseOutcome: string | null | undefined;
  confirmedBy: string | null | undefined;
  needsConfirmation: boolean;
  distinctCasesCount: number;
  hasConfirmedLink: boolean;
}

export interface IndicatorEligibilityResult {
  eligible: boolean;
  reason_code: IndicatorEligibilityReason;
}

export function evaluateIndicatorEligibility(
  input: IndicatorEligibilityInput
): IndicatorEligibilityResult {
  if (input.caseOutcome !== "confirmed_scam") {
    return { eligible: false, reason_code: "case_not_confirmed_scam" };
  }
  if (!input.confirmedBy || input.needsConfirmation) {
    return { eligible: false, reason_code: "entity_not_confirmed" };
  }
  if (input.distinctCasesCount < MIN_DISTINCT_CASES) {
    return { eligible: false, reason_code: "insufficient_cases" };
  }
  if (!input.hasConfirmedLink) {
    return { eligible: false, reason_code: "link_not_confirmed" };
  }
  return { eligible: true, reason_code: "ok" };
}
