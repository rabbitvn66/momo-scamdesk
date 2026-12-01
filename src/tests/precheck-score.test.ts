import { describe, expect, it } from "vitest";
import { scorePrecheck } from "@/lib/precheck/score";
import { PrecheckInputSchema, type PrecheckInput } from "@/lib/precheck/types";

const baseInput: PrecheckInput = {
  recipient: "DEMO-PHONE-0001",
  amount_vnd: 500_000,
  memo: "Tien an trua",
  context: {
    first_time_recipient: false,
    typical_amount_vnd: 500_000,
    guided_by_third_party: false,
  },
};

describe("precheck scoring (Stage 1)", () => {
  it("trả về mức low cho giao dịch bình thường", () => {
    const res = scorePrecheck(baseInput, { available: true, matched: false });
    expect(res.level).toBe("low");
    expect(res.score).toBe(0);
    expect(res.signals).toEqual([]);
    expect(res.illustrative).toBe(true);
    expect(res.intel_available).toBe(true);
  });

  it("ép lên mức high khi người nhận khớp entity đã xác nhận", () => {
    const res = scorePrecheck(baseInput, {
      available: true,
      matched: true,
      scenario_family: "police_impersonation",
    });
    expect(res.level).toBe("high");
    expect(res.score).toBeGreaterThanOrEqual(100);
    expect(res.matched_scenario_family).toBe("police_impersonation");
    expect(res.signals.some((s) => s.code === "known_confirmed_recipient")).toBe(true);
  });

  it("tính đúng các tín hiệu số tiền bất thường, lần đầu, có người hướng dẫn", () => {
    const res = scorePrecheck(
      {
        ...baseInput,
        amount_vnd: 100_000_000,
        context: {
          first_time_recipient: true,
          typical_amount_vnd: 2_000_000,
          guided_by_third_party: true,
        },
      },
      { available: true, matched: false }
    );
    // 5x (+25) + >=100m (+10) + first_time (+10) + guided (+25) = 70 -> high
    expect(res.score).toBe(70);
    expect(res.level).toBe("high");
  });

  it("kiểm tra biên ngưỡng medium (30) và high (60)", () => {
    // typical=null, amount=20_000_000 (+15) + first_time (+10) = 25 -> low
    const lowRes = scorePrecheck(
      {
        ...baseInput,
        amount_vnd: 20_000_000,
        context: { first_time_recipient: true, typical_amount_vnd: null, guided_by_third_party: false },
      },
      { available: true, matched: false }
    );
    expect(lowRes.score).toBe(25);
    expect(lowRes.level).toBe("low");

    // + guided (+25) + first_time (+10) = 35 -> medium
    const medRes = scorePrecheck(
      {
        ...baseInput,
        amount_vnd: 500_000,
        context: { first_time_recipient: true, typical_amount_vnd: 500_000, guided_by_third_party: true },
      },
      { available: true, matched: false }
    );
    expect(medRes.score).toBe(35);
    expect(medRes.level).toBe("medium");
  });

  it("regex memo khớp từ khóa & mã số nhưng không khớp lời nhắn bình thường", () => {
    const normal1 = scorePrecheck(
      { ...baseInput, memo: "Tien an trua" },
      { available: true, matched: false }
    );
    const normal2 = scorePrecheck(
      { ...baseInput, memo: "Tra no tien cafe" },
      { available: true, matched: false }
    );
    expect(normal1.signals).toHaveLength(0);
    expect(normal2.signals).toHaveLength(0);

    const suspKeywords = scorePrecheck(
      { ...baseInput, memo: "Chuyen tien doi soat tai khoan tam giu" },
      { available: true, matched: false }
    );
    expect(suspKeywords.signals.some((s) => s.code === "suspicious_memo")).toBe(true);
    expect(suspKeywords.score).toBe(20);

    const suspBoth = scorePrecheck(
      { ...baseInput, memo: "Gui ma xac minh OTP 482910" },
      { available: true, matched: false }
    );
    expect(suspBoth.score).toBe(35); // capped at 35
  });

  it("đánh dấu intel_available: false khi DB lỗi nhưng vẫn chấm điểm các tín hiệu khác", () => {
    const res = scorePrecheck(
      {
        ...baseInput,
        context: {
          first_time_recipient: true,
          typical_amount_vnd: 500_000,
          guided_by_third_party: true,
        },
      },
      { available: false, matched: false }
    );
    expect(res.intel_available).toBe(false);
    expect(res.score).toBe(35);
    expect(res.level).toBe("medium");
  });

  it("từ chối đầu vào không hợp lệ qua Zod", () => {
    expect(
      PrecheckInputSchema.safeParse({
        recipient: "123",
        amount_vnd: -10,
        memo: "",
        context: { first_time_recipient: true, typical_amount_vnd: null, guided_by_third_party: false },
      }).success
    ).toBe(false);

    expect(
      PrecheckInputSchema.safeParse({
        recipient: "DEMO-ACC-0001",
        amount_vnd: 1000,
        memo: "a".repeat(301),
        context: { first_time_recipient: true, typical_amount_vnd: null, guided_by_third_party: false },
      }).success
    ).toBe(false);
  });
});
