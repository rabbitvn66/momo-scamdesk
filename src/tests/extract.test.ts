import { describe, it, expect, vi } from "vitest";
import { extractCaseDetails } from "../lib/ai/extract";
import * as adapterModule from "../lib/ai/adapter";
import { CaseExtractionResult } from "../lib/ai/schemas/extraction";

describe("Extraction Pipeline (extract.ts)", () => {
  const validMockResult: CaseExtractionResult = {
    summary: "Đối tượng mạo danh công an điều tra đe dọa rửa tiền và yêu cầu chuyển tiền",
    amount_vnd: 50000000,
    transaction_time: "2026-11-20T09:30:00Z",
    entities: [
      {
        type: "account",
        value_raw: "DEMO-ACC-0012",
        value_normalized: "DEMO-ACC-0012",
        bank: "DEMO-BANK",
        confidence_level: "high",
      },
      {
        type: "phone",
        value_raw: "+84 912 345 678",
        value_normalized: "0912345678",
        confidence_level: "high",
      },
      {
        type: "domain",
        value_raw: "https://kiemtra-hoso.example/login",
        value_normalized: "kiemtra-hoso.example",
        confidence_level: "high",
      },
    ],
    tactic_profile: {
      attack_vector: {
        value: "call",
        provenance: "in_material",
        level: "high",
        evidence: [{ source: "text", excerpt: "Đối tượng gọi điện" }],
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
        evidence: [{ source: "text", excerpt: "chuyển khoản 50,000,000 VND" }],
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
        value: ["Gọi điện đe dọa", "Yêu cầu chuyển tiền tạm giữ"],
        provenance: "in_material",
        level: "high",
        evidence: [{ source: "text", excerpt: "thông báo tôi liên quan rửa tiền" }],
      },
      url_pattern: {
        value: "kiemtra-hoso.example",
        provenance: "in_material",
        level: "high",
        evidence: [{ source: "text", excerpt: "kiemtra-hoso.example" }],
      },
      distinctive_markers: {
        value: null,
        provenance: "inferred",
        level: "low",
        evidence: [],
      },
      scenario_family: "police_impersonation",
    },
  };

  const sampleRawText = `
    Đối tượng gọi điện tự xưng cán bộ công an Cục Cảnh sát điều tra thông báo tôi liên quan rửa tiền.
    Yêu cầu tôi chuyển khoản 50,000,000 VND vào tài khoản DEMO-ACC-0012.
    Truy cập link kiemtra-hoso.example để xem lệnh bắt.
  `;

  it("Trích xuất thành công và chuẩn hóa thực thể đúng chuẩn khi adapter trả dữ liệu hợp lệ", async () => {
    vi.spyOn(adapterModule, "generateStructured").mockResolvedValueOnce({
      success: true,
      data: validMockResult,
      cached: false,
      degraded: false,
    });

    const result = await extractCaseDetails({ rawText: sampleRawText });

    expect(result).not.toBeNull();
    expect(result?.summary).toContain("Đối tượng mạo danh công an");
    expect(result?.amount_vnd).toBe(50000000);
    expect(result?.entities.length).toBe(3);

    // Kiểm tra chuẩn hóa số điện thoại tự động từ +84 912 345 678 -> 0912345678
    const phoneEntity = result?.entities.find((e) => e.type === "phone");
    expect(phoneEntity?.value_raw).toBe("+84 912 345 678");
    expect(phoneEntity?.value_normalized).toBe("0912345678");

    // Kiểm tra chuẩn hóa domain
    const domainEntity = result?.entities.find((e) => e.type === "domain");
    expect(domainEntity?.value_normalized).toBe("kiemtra-hoso.example");
  });

  it("Xử lý đúng khi adapter trả về degraded/failure -> trả về null, không crash", async () => {
    vi.spyOn(adapterModule, "generateStructured").mockResolvedValueOnce({
      success: false,
      data: null,
      error: "Timeout calling Gemini API",
      degraded: true,
    });

    const result = await extractCaseDetails({ rawText: sampleRawText });
    expect(result).toBeNull();
  });

  it("Lọc bỏ evidence không tồn tại trong văn bản gốc mà adapter trả về", async () => {
    const resultWithFabricatedEvidence: CaseExtractionResult = {
      ...validMockResult,
      tactic_profile: {
        ...validMockResult.tactic_profile,
        impersonated_organization: {
          value: "Tòa án Nhân dân Tối cao",
          provenance: "in_material",
          level: "high",
          evidence: [
            {
              source: "text",
              excerpt: "Đoạn trích này hoàn toàn không có trong văn bản gốc",
            },
          ],
        },
      },
    };

    vi.spyOn(adapterModule, "generateStructured").mockResolvedValueOnce({
      success: true,
      data: resultWithFabricatedEvidence,
      cached: false,
      degraded: false,
    });

    const result = await extractCaseDetails({ rawText: sampleRawText });
    expect(result).not.toBeNull();

    // Bằng chứng bịa đặt phải bị loại bỏ và level bị hạ xuống low
    const orgField = result?.tactic_profile.impersonated_organization;
    expect(orgField?.evidence.length).toBe(0);
    expect(orgField?.level).toBe("low");
    expect(orgField?.provenance).toBe("inferred");
  });
});
