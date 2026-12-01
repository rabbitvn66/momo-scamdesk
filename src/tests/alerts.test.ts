import { describe, expect, it } from "vitest";
import { aggregateAlerts, sanitizeAlertCase } from "@/lib/alerts/aggregate";
import { ALERT_GUIDANCE } from "@/lib/alerts/guidance";

describe("alerts aggregate & whitelist", () => {
  it("đếm đúng theo họ và kênh, chỉ tính ca confirmed_scam và bỏ qua họ other", () => {
    const cases = [
      sanitizeAlertCase({
        outcome: "confirmed_scam",
        is_synthetic: true,
        scenario_family: "police_impersonation",
        updated_at: "2026-12-01T08:00:00.000Z",
        tactic_profile: {
          attack_vector: { value: "call" },
          payment_channel: { value: "bank_transfer" },
          impersonated_role: { value: "police_officer" },
          requested_action: { value: "transfer_money" },
        },
      }),
      sanitizeAlertCase({
        outcome: "confirmed_scam",
        is_synthetic: true,
        scenario_family: "police_impersonation",
        updated_at: "2026-12-01T09:30:00.000Z",
        tactic_profile: {
          attack_vector: { value: "social_chat" },
          payment_channel: { value: "bank_transfer" },
          impersonated_role: { value: "investigator" },
          requested_action: { value: "share_otp" },
        },
      }),
      sanitizeAlertCase({
        outcome: "not_scam",
        is_synthetic: true,
        scenario_family: "police_impersonation",
        updated_at: "2026-12-01T10:00:00.000Z",
        tactic_profile: {
          attack_vector: { value: "call" },
        },
      }),
      sanitizeAlertCase({
        outcome: "confirmed_scam",
        is_synthetic: true,
        scenario_family: "other",
        updated_at: "2026-12-01T11:00:00.000Z",
        tactic_profile: {
          attack_vector: { value: "sms" },
        },
      }),
    ];

    const result = aggregateAlerts(cases, new Date("2026-12-01T12:00:00.000Z"));
    expect(result.totalConfirmedCases).toBe(2);
    expect(result.families.police_impersonation.confirmedCount).toBe(2);
    expect(result.families.police_impersonation.latestUpdatedAt).toBe("2026-12-01T09:30:00.000Z");
    expect(result.families.police_impersonation.distributions.payment_channel).toEqual([
      { slug: "bank_transfer", count: 2 },
    ]);
    expect(result.families.police_impersonation.distributions.attack_vector).toEqual([
      { slug: "call", count: 1 },
      { slug: "social_chat", count: 1 },
    ]);
    expect(result.families.investment_or_job.confirmedCount).toBe(0);
    expect(result.families.fake_receipt.confirmedCount).toBe(0);
  });

  it("không để lọt trường ngoài whitelist ra output JSON", () => {
    const rawWithSentinels = {
      id: "DEMO-CASE-ID-9999",
      access_token: "DEMO-TOKEN-9999",
      owner: "analyst-secret-owner",
      outcome: "confirmed_scam",
      is_synthetic: true,
      scenario_family: "fake_receipt",
      updated_at: "2026-12-01T08:00:00.000Z",
      raw_text: "Chuyển khoản vào DEMO-ACC-9999 tại secret.example",
      summary: "Tóm tắt chứa DEMO-ACC-9999",
      amount_vnd: 99999999,
      entities: [{ type: "account", value: "DEMO-ACC-9999" }],
      tactic_profile: {
        attack_vector: { value: "social_chat" },
        payment_channel: { value: "ewallet" },
        impersonated_role: { value: "buyer" },
        requested_action: { value: "transfer_money" },
        url_pattern: { value: "https://secret.example/login" },
        distinctive_markers: { value: ["DEMO-ACC-9999", "secret.example"] },
        impersonated_organization: { value: "Tổ chức bí mật secret.example" },
        scenario_steps: { value: ["Bước 1: gửi link secret.example"] },
      },
    };

    const sanitized = sanitizeAlertCase(rawWithSentinels);
    const result = aggregateAlerts([sanitized]);
    const serialized = JSON.stringify(result);

    expect(serialized).not.toContain("DEMO-ACC-9999");
    expect(serialized).not.toContain("secret.example");
    expect(serialized).not.toContain("DEMO-CASE-ID-9999");
    expect(serialized).not.toContain("DEMO-TOKEN-9999");
    expect(serialized).not.toContain("analyst-secret-owner");
    expect(serialized).not.toContain("99999999");
  });

  it("gộp các giá trị slug lạ ngoài vocab vào other", () => {
    const cases = [
      sanitizeAlertCase({
        outcome: "confirmed_scam",
        is_synthetic: true,
        scenario_family: "investment_or_job",
        updated_at: "2026-12-01T08:00:00.000Z",
        tactic_profile: {
          attack_vector: { value: "carrier_pigeon_custom" },
          payment_channel: { value: "unknown_channel_xyz" },
          impersonated_role: { value: "freeform_role_abc" },
          requested_action: { value: "freeform_action_123" },
        },
      }),
    ];

    const result = aggregateAlerts(cases);
    const dist = result.families.investment_or_job.distributions;
    expect(dist.attack_vector).toEqual([{ slug: "other", count: 1 }]);
    expect(dist.payment_channel).toEqual([{ slug: "other", count: 1 }]);
    expect(dist.impersonated_role).toEqual([{ slug: "other", count: 1 }]);
    expect(dist.requested_action).toEqual([{ slug: "other", count: 1 }]);
  });

  it("xử lý dữ liệu rỗng an toàn không gây lỗi", () => {
    const result = aggregateAlerts([]);
    expect(result.totalConfirmedCases).toBe(0);
    expect(result.families.police_impersonation.confirmedCount).toBe(0);
    expect(result.families.investment_or_job.confirmedCount).toBe(0);
    expect(result.families.fake_receipt.confirmedCount).toBe(0);
  });
});

describe("guidance safety", () => {
  it("không chứa chuỗi giống số điện thoại, hotline hoặc URL", () => {
    const serialized = JSON.stringify(ALERT_GUIDANCE);
    const urlPattern = /https?:\/\/|www\.|\.com\b|\.vn\b|\.org\b|\.net\b/i;
    const phonePattern = /\b(0\d{8,10}|1900\d{4,6}|1800\d{4,6}|\+84\d{8,10})\b/;

    expect(serialized).not.toMatch(urlPattern);
    expect(serialized).not.toMatch(phonePattern);
  });
});
