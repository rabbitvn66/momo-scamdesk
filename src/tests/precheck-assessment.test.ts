import { describe, expect, it } from "vitest";
import { issueAssessment, verifyAssessment, AssessmentError } from "@/lib/precheck/assessment";
import { scorePrecheck } from "@/lib/precheck/score";
import { explainPrecheck, type GeneratePrecheckFn } from "@/lib/precheck/explain";
import type { PrecheckInput } from "@/lib/precheck/types";

const secret = "local-unit-test-assessment-secret-at-least-32-characters";
const input: PrecheckInput = {
  recipient: "DEMO-ACC-7011", amount_vnd: 1_000_000, memo: "OTP",
  context: { first_time_recipient: false, typical_amount_vnd: 1_000_000, guided_by_third_party: false },
};
const ai: GeneratePrecheckFn = async () => ({
  success: true, cached: false, degraded: false,
  data: { explanation_vi: "Hãy kiểm tra lại thông tin giao dịch mô phỏng.", scenario_family: null,
    extra_signals: ["urgency_pressure", "secrecy_request"] },
});

describe("signed precheck assessment", () => {
  it("accepts a rule-low result raised to medium by validated AI signals", async () => {
    const rule = scorePrecheck(input, { available: true, matched: false });
    expect(rule.level).toBe("low");
    const explained = await explainPrecheck(input, rule, { generateFn: ai });
    expect(explained.level).toBe("medium");
    const token = issueAssessment(input, rule, explained, secret, 100_000);
    expect(verifyAssessment(input, token, secret, 100_001)).toMatchObject({
      level: "medium", score: explained.score,
      signals: expect.arrayContaining([expect.objectContaining({ code: "urgency_pressure" }),
        expect.objectContaining({ code: "secrecy_request" })]),
    });
  });

  it("rejects tampering, wrong input, old rules and expiry", async () => {
    const rule = scorePrecheck(input, { available: true, matched: false });
    const explained = await explainPrecheck(input, rule, { generateFn: ai });
    const token = issueAssessment(input, rule, explained, secret, 100_000);
    const [payload, signature] = token.split(".");
    const changed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, unknown>;
    changed.level = "high";
    const tampered = `${Buffer.from(JSON.stringify(changed)).toString("base64url")}.${signature}`;
    expect(() => verifyAssessment(input, tampered, secret, 100_001)).toThrow(AssessmentError);
    expect(() => verifyAssessment({ ...input, amount_vnd: 2_000_000 }, token, secret, 100_001)).toThrow(AssessmentError);
    expect(() => verifyAssessment(input, token, secret, 100_000 + 15 * 60 * 1000)).toThrow(AssessmentError);
    expect(() => verifyAssessment(input, token, "another-server-secret", 100_001)).toThrow(AssessmentError);
    const oldRule = { ...rule, config_version: "precheck_config_v1" };
    const oldToken = issueAssessment(input, oldRule, explained, secret, 100_000);
    expect(() => verifyAssessment(input, oldToken, secret, 100_001)).toThrow(AssessmentError);
  });
});
