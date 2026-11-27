import { describe, it, expect, vi, beforeEach } from "vitest";
import { extractCaseDetails, readDigitsFromImage } from "../lib/ai/extract";
import * as adapterModule from "../lib/ai/adapter";
import { CaseExtractionResult } from "../lib/ai/schemas/extraction";
import { DIGITS_PROMPT_V1 } from "../lib/ai/prompts/digits.v1";
import { EXTRACT_PROMPT_V2 } from "../lib/ai/prompts/extract.v2";

describe("Extraction Pipeline & Two-Pass Image Verification (extract.ts)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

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
        needs_confirmation: false,
      },
      {
        type: "phone",
        value_raw: "+84 912 345 678",
        value_normalized: "0912345678",
        bank: null,
        confidence_level: "high",
        needs_confirmation: false,
      },
      {
        type: "domain",
        value_raw: "https://kiemtra-hoso.example/login",
        value_normalized: "kiemtra-hoso.example",
        bank: null,
        confidence_level: "high",
        needs_confirmation: false,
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

  it("Trích xuất văn bản thành công và dùng EXTRACT_PROMPT_V2", async () => {
    let usedSystem = "";
    vi.spyOn(adapterModule, "generateStructured").mockImplementation(async (options) => {
      usedSystem = options.system;
      return {
        success: true,
        data: validMockResult,
        cached: false,
        degraded: false,
      };
    });

    const response = await extractCaseDetails({ rawText: sampleRawText });

    expect(response).not.toBeNull();
    expect(usedSystem).toBe(EXTRACT_PROMPT_V2);
    expect(response?.result.summary).toContain("Đối tượng mạo danh công an");
    expect(response?.result.amount_vnd).toBe(50000000);
    expect(response?.result.entities.length).toBe(3);
    expect(response?.needs_confirmation_fields).toEqual([]);

    // Kiểm tra chuẩn hóa số điện thoại tự động từ +84 912 345 678 -> 0912345678
    const phoneEntity = response?.result.entities.find((e) => e.type === "phone");
    expect(phoneEntity?.value_raw).toBe("+84 912 345 678");
    expect(phoneEntity?.value_normalized).toBe("0912345678");

    // Kiểm tra chuẩn hóa domain
    const domainEntity = response?.result.entities.find((e) => e.type === "domain");
    expect(domainEntity?.value_normalized).toBe("kiemtra-hoso.example");
  });

  it("Xử lý đúng khi adapter trả về degraded/failure -> trả về null, không crash", async () => {
    vi.spyOn(adapterModule, "generateStructured").mockResolvedValueOnce({
      success: false,
      data: null,
      error: "Timeout calling Gemini API",
      degraded: true,
    });

    const response = await extractCaseDetails({ rawText: sampleRawText });
    expect(response).toBeNull();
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

    const response = await extractCaseDetails({ rawText: sampleRawText });
    expect(response).not.toBeNull();

    // Bằng chứng bịa đặt phải bị loại bỏ và level bị hạ xuống low
    const orgField = response?.result.tactic_profile.impersonated_organization;
    expect(orgField?.evidence.length).toBe(0);
    expect(orgField?.level).toBe("low");
    expect(orgField?.provenance).toBe("inferred");
  });

  describe("Hai lần đọc chữ số cho ảnh (Task T1 / B7)", () => {
    const mockImage = [{ mimeType: "image/png", dataBase64: "dummyBase64" }];

    it("1. Hai lần đọc khớp nhau: không cờ needs_confirmation và needs_confirmation_fields rỗng", async () => {
      vi.spyOn(adapterModule, "generateStructured")
        // Lần 1: Trích xuất tổng thể từ ảnh
        .mockResolvedValueOnce({
          success: true,
          data: validMockResult,
          cached: false,
          degraded: false,
        })
        // Lần 2: Đọc chữ số độc lập
        .mockResolvedValueOnce({
          success: true,
          data: {
            account_number: "DEMO-ACC-0012",
            amount_vnd: "50000000",
            transaction_time: "2026-11-20T09:30:00Z",
          },
          cached: false,
          degraded: false,
        });

      const response = await extractCaseDetails({ images: mockImage });

      expect(response).not.toBeNull();
      expect(response?.needs_confirmation_fields).toEqual([]);

      const accountEntity = response?.result.entities.find((e) => e.type === "account");
      expect(accountEntity?.needs_confirmation).toBe(false);
    });

    it("2. Hai lần đọc lệch chữ số: gắn cờ needs_confirmation và thêm vào needs_confirmation_fields (không sửa giá trị)", async () => {
      vi.spyOn(adapterModule, "generateStructured")
        // Lần 1: Trích xuất tổng thể
        .mockResolvedValueOnce({
          success: true,
          data: validMockResult,
          cached: false,
          degraded: false,
        })
        // Lần 2: Đọc chữ số bị lệch số tài khoản và số tiền
        .mockResolvedValueOnce({
          success: true,
          data: {
            account_number: "DEMO-ACC-9999", // Lệch với DEMO-ACC-0012
            amount_vnd: "60000000",          // Lệch với 50000000
            transaction_time: "2026-11-20T09:30:00Z",
          },
          cached: false,
          degraded: false,
        });

      const response = await extractCaseDetails({ images: mockImage });

      expect(response).not.toBeNull();
      expect(response?.needs_confirmation_fields).toContain("account_number");
      expect(response?.needs_confirmation_fields).toContain("amount_vnd");

      const accountEntity = response?.result.entities.find((e) => e.type === "account");
      expect(accountEntity?.needs_confirmation).toBe(true);
      // Đảm bảo KHÔNG tự ý ghi đè/sửa giá trị gốc
      expect(accountEntity?.value_raw).toBe("DEMO-ACC-0012");
      expect(response?.result.amount_vnd).toBe(50000000);
    });

    it("3. Lần đọc thứ hai thất bại: gắn cờ needs_confirmation cho account và amount", async () => {
      vi.spyOn(adapterModule, "generateStructured")
        // Lần 1: Trích xuất tổng thể thành công
        .mockResolvedValueOnce({
          success: true,
          data: validMockResult,
          cached: false,
          degraded: false,
        })
        // Lần 2: Đọc chữ số bị lỗi/degraded
        .mockResolvedValueOnce({
          success: false,
          data: null,
          error: "Model degraded on OCR pass",
          degraded: true,
        });

      const response = await extractCaseDetails({ images: mockImage });

      expect(response).not.toBeNull();
      expect(response?.needs_confirmation_fields).toContain("account_number");
      expect(response?.needs_confirmation_fields).toContain("amount_vnd");

      const accountEntity = response?.result.entities.find((e) => e.type === "account");
      expect(accountEntity?.needs_confirmation).toBe(true);
      expect(accountEntity?.value_raw).toBe("DEMO-ACC-0012");
    });

    it("4. readDigitsFromImage gọi generateStructured đúng DIGITS_PROMPT_V1", async () => {
      let capturedSystem = "";
      vi.spyOn(adapterModule, "generateStructured").mockImplementation(async (options) => {
        capturedSystem = options.system;
        return {
          success: true,
          data: {
            account_number: "123456",
            amount_vnd: "1000000",
            transaction_time: null,
          },
          cached: false,
          degraded: false,
        };
      });

      const digits = await readDigitsFromImage(mockImage);
      expect(digits).not.toBeNull();
      expect(capturedSystem).toBe(DIGITS_PROMPT_V1);
      expect(digits?.account_number).toBe("123456");
    });
  });
});
