import { describe, it, expect, vi } from "vitest";
import {
  extractFreeTextFields,
  canonicalStringify,
  computeSymmetricComparisonCacheKey,
  compareFreeTextFields,
} from "../lib/ai/compare";
import { TacticProfile } from "../lib/ai/schemas/tactic-profile";
import * as adapterModule from "../lib/ai/adapter";
import { COMPARE_PROMPT_V2 } from "../lib/ai/prompts/compare.v2";

describe("Symmetric Comparison Cache & Free Text Extraction (Task T1 / B5)", () => {
  const profileA: TacticProfile = {
    attack_vector: {
      value: "call",
      provenance: "in_material",
      level: "high",
      evidence: [{ source: "text", excerpt: "gọi điện" }],
    },
    impersonated_role: {
      value: "police_officer",
      provenance: "in_material",
      level: "high",
      evidence: [{ source: "text", excerpt: "cán bộ công an" }],
    },
    impersonated_organization: {
      value: "Cục Cảnh sát điều tra",
      provenance: "in_material",
      level: "high",
      evidence: [{ source: "text", excerpt: "Cục Cảnh sát điều tra" }],
    },
    requested_action: {
      value: "transfer_money",
      provenance: "in_material",
      level: "high",
      evidence: [{ source: "text", excerpt: "chuyển tiền" }],
    },
    requested_tool: {
      value: null,
      provenance: "inferred",
      level: "low",
      evidence: [],
    },
    payment_channel: {
      value: "bank_transfer",
      provenance: "in_material",
      level: "high",
      evidence: [{ source: "text", excerpt: "chuyển khoản" }],
    },
    scenario_steps: {
      value: ["Gọi điện xưng công an", "Yêu cầu chuyển tiền điều tra"],
      provenance: "reporter_statement",
      level: "medium",
      evidence: [],
    },
    url_pattern: {
      value: "kiemtra-hoso.example",
      provenance: "in_material",
      level: "high",
      evidence: [{ source: "text", excerpt: "kiemtra-hoso.example" }],
    },
    distinctive_markers: {
      value: ["Lệnh bắt 24h"],
      provenance: "in_material",
      level: "high",
      evidence: [{ source: "text", excerpt: "Lệnh bắt 24h" }],
    },
    scenario_family: "police_impersonation",
  };

  const profileB: TacticProfile = {
    ...profileA,
    impersonated_organization: {
      value: "Bộ Công An",
      provenance: "in_material",
      level: "high",
      evidence: [{ source: "text", excerpt: "Bộ Công An" }],
    },
    scenario_steps: {
      value: ["Gọi điện thông báo có lệnh bắt", "Ép chuyển khoản vào tài khoản tạm giữ"],
      provenance: "reporter_statement",
      level: "medium",
      evidence: [],
    },
    url_pattern: {
      value: "xacminh-hoso.example",
      provenance: "in_material",
      level: "high",
      evidence: [{ source: "text", excerpt: "xacminh-hoso.example" }],
    },
    distinctive_markers: {
      value: ["Ảnh dấu đỏ Bộ Công An"],
      provenance: "in_material",
      level: "high",
      evidence: [{ source: "text", excerpt: "Ảnh dấu đỏ Bộ Công An" }],
    },
  };

  it("extractFreeTextFields chỉ trích xuất đúng 4 trường tự do", () => {
    const extracted = extractFreeTextFields(profileA);
    const keys = Object.keys(extracted).sort();
    expect(keys).toEqual([
      "distinctive_markers",
      "impersonated_organization",
      "scenario_steps",
      "url_pattern",
    ]);
  });

  it("canonicalStringify sắp xếp key theo thứ tự bảng chữ cái bất kể thứ tự khởi tạo", () => {
    const obj1 = { z: 1, a: 2, m: { y: 10, b: 20 } };
    const obj2 = { a: 2, m: { b: 20, y: 10 }, z: 1 };
    expect(canonicalStringify(obj1)).toBe(canonicalStringify(obj2));
  });

  it("Tính cache key đối xứng: (A, B) và (B, A) luôn cho cùng 1 key", () => {
    const keyAB = computeSymmetricComparisonCacheKey(profileA, profileB);
    const keyBA = computeSymmetricComparisonCacheKey(profileB, profileA);

    expect(keyAB).toBe(keyBA);
    expect(keyAB.startsWith("compare_")).toBe(true);
  });

  it("Thay đổi đúng 1 ký tự trong trường tự do sẽ tạo ra cache key khác", () => {
    const keyOriginal = computeSymmetricComparisonCacheKey(profileA, profileB);

    const modifiedProfileB: TacticProfile = {
      ...profileB,
      impersonated_organization: {
        ...profileB.impersonated_organization,
        value: "Bộ Công An 2", // đổi 1 ký tự
      },
    };

    const keyModified = computeSymmetricComparisonCacheKey(profileA, modifiedProfileB);
    expect(keyModified).not.toBe(keyOriginal);
  });

  it("Thay đổi trường ngoài 4 trường tự do (như attack_vector) KHÔNG làm thay đổi cache key", () => {
    const keyOriginal = computeSymmetricComparisonCacheKey(profileA, profileB);

    const profileBChangedNonFreeField: TacticProfile = {
      ...profileB,
      attack_vector: {
        value: "sms", // đổi từ "call" sang "sms"
        provenance: "in_material",
        level: "high",
        evidence: [],
      },
    };

    const keyUnchanged = computeSymmetricComparisonCacheKey(profileA, profileBChangedNonFreeField);
    expect(keyUnchanged).toBe(keyOriginal);
  });

  it("compareFreeTextFields chỉ gửi 4 trường tự do vào input của LLM và sử dụng COMPARE_PROMPT_V2", async () => {
    let capturedOptions: unknown = null;

    vi.spyOn(adapterModule, "generateStructured").mockImplementationOnce(async (options) => {
      capturedOptions = options;
      return {
        success: true,
        data: {
          field_results: [],
          counter_evidence: [],
          summary_reason: "Test comparison reason",
        },
        cached: false,
        degraded: false,
      };
    });

    const result = await compareFreeTextFields(profileA, profileB);
    expect(result).not.toBeNull();
    expect(capturedOptions).not.toBeNull();

    const opts = capturedOptions as {
      system: string;
      input: string;
      cacheKey: string;
    };

    expect(opts.system).toBe(COMPARE_PROMPT_V2);
    expect(opts.cacheKey).toBe(computeSymmetricComparisonCacheKey(profileA, profileB));

    const parsedInput = JSON.parse(opts.input);
    expect(Object.keys(parsedInput.case_a).sort()).toEqual([
      "distinctive_markers",
      "impersonated_organization",
      "scenario_steps",
      "url_pattern",
    ]);
    expect(parsedInput.case_a.attack_vector).toBeUndefined();
    expect(parsedInput.case_a.scenario_family).toBeUndefined();
  });
});
