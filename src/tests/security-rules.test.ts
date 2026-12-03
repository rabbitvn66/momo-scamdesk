import { describe, expect, it } from "vitest";
import { SECURITY_RULES_V1 } from "@/lib/security/config";
import {
  computeBucket,
  computeDedupeKey,
  evaluateRuleThreshold,
} from "@/lib/security/rules";

describe("security rules (Part B)", () => {
  it("synthetic normal activity stays below alert threshold; labeled burst triggers", () => {
    const rule = SECURITY_RULES_V1.rules.find((r) => r.rule_code === "login_brute_force");
    expect(rule).toBeDefined();
    if (!rule) return;
    const normal = { eventCount: 1, distinctTargets: 0, countsByCode: { sec_login_failed: 1 } };
    const syntheticBurst = { eventCount: 5, distinctTargets: 0, countsByCode: { sec_login_failed: 5 } };
    expect(evaluateRuleThreshold(rule, normal)).toBeNull();
    expect(evaluateRuleThreshold(rule, syntheticBurst)).not.toBeNull();
  });
  it("kiểm tra biên ngưỡng login_brute_force", () => {
    const rule = SECURITY_RULES_V1.rules.find((r) => r.rule_code === "login_brute_force")!;
    expect(
      evaluateRuleThreshold(rule, { eventCount: 4, distinctTargets: 0, countsByCode: {} })
    ).toBeNull();
    expect(
      evaluateRuleThreshold(rule, {
        eventCount: 5,
        distinctTargets: 0,
        countsByCode: { sec_login_failed: 5 },
      })
    ).toEqual({ severity: "medium", metric: 5 });
    expect(
      evaluateRuleThreshold(rule, {
        eventCount: 8,
        distinctTargets: 0,
        countsByCode: { sec_login_failed: 8 },
      })
    ).toEqual({ severity: "high", metric: 8 });
  });

  it("indicator_probe đếm target KHÁC NHAU (1 target 20 lần KHÔNG kích hoạt)", () => {
    const rule = SECURITY_RULES_V1.rules.find((r) => r.rule_code === "indicator_probe")!;
    expect(
      evaluateRuleThreshold(rule, { eventCount: 20, distinctTargets: 1, countsByCode: {} })
    ).toBeNull();
    expect(
      evaluateRuleThreshold(rule, { eventCount: 8, distinctTargets: 8, countsByCode: {} })
    ).toEqual({ severity: "medium", metric: 8 });
  });

  it("dedupe_key thay đổi theo bucket thời gian", () => {
    const t1 = new Date("2026-12-01T10:00:00.000Z");
    const t2 = new Date("2026-12-01T10:11:00.000Z");
    const b1 = computeBucket(t1, 10);
    const b2 = computeBucket(t2, 10);
    expect(b1).not.toBe(b2);
    expect(computeDedupeKey("login_brute_force", "abc123", b1)).toBe(
      `login_brute_force:abc123:${b1}`
    );
  });
});
