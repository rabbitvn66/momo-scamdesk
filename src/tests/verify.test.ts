import { describe, it, expect } from "vitest";
import {
  verifyVerbatimExcerpt,
  compareDigitReadings,
  validateProfileEvidence,
  validateExtractionResult,
} from "../lib/ai/verify";
import { TacticProfile } from "../lib/ai/schemas/tactic-profile";
import { CaseExtractionResult } from "../lib/ai/schemas/extraction";

describe("Evidence Validation & Deterministic Verification (verify.ts)", () => {
  const sampleReportText = `
    Đối tượng gọi điện tự xưng là cán bộ công an điều tra DEMO-POLICE-01 thông báo tôi liên quan rửa tiền.
    Yêu cầu tôi chuyển khoản 50,000,000 VND vào tài khoản DEMO-ACC-0012 tại ngân hàng DEMO-BANK.
    Sau đó gửi link kiemtra-hoso.example để xem lệnh bắt.
  `;

  describe("verifyVerbatimExcerpt", () => {
    it("Xác minh đoạn trích có mặt nguyên văn (kể cả khác biệt khoảng trắng xuống dòng)", () => {
      expect(
        verifyVerbatimExcerpt(
          sampleReportText,
          "cán bộ công an điều tra DEMO-POLICE-01"
        )
      ).toBe(true);

      expect(
        verifyVerbatimExcerpt(
          sampleReportText,
          "chuyển khoản 50,000,000 VND vào tài khoản DEMO-ACC-0012"
        )
      ).toBe(true);
    });

    it("Loại bỏ đoạn trích bị chế tạo, sai lệch hoặc không có trong văn bản gốc", () => {
      expect(
        verifyVerbatimExcerpt(
          sampleReportText,
          "yêu cầu nộp tiền bảo lãnh tại cơ quan"
        )
      ).toBe(false);

      expect(verifyVerbatimExcerpt(sampleReportText, "")).toBe(false);
      expect(verifyVerbatimExcerpt("", "cán bộ công an")).toBe(false);
    });
  });

  describe("compareDigitReadings", () => {
    it("Xác nhận khớp khi 2 lần đọc chữ số giống nhau", () => {
      expect(compareDigitReadings("50000000", "50.000.000")).toBe(true);
      expect(compareDigitReadings("123456789", "123-456-789")).toBe(true);
    });

    it("Phát hiện lệch chữ số để kích hoạt needs_confirmation", () => {
      expect(compareDigitReadings("50000000", "5000000")).toBe(false);
      expect(compareDigitReadings("123456789", "123456780")).toBe(false);
      expect(compareDigitReadings("", "")).toBe(false);
    });
  });

  describe("validateProfileEvidence & validateExtractionResult", () => {
    const mockTacticProfile: TacticProfile = {
      attack_vector: {
        value: "call",
        provenance: "in_material",
        level: "high",
        evidence: [
          {
            source: "text",
            excerpt: "Đối tượng gọi điện tự xưng",
          },
        ],
      },
      impersonated_role: {
        value: "police_officer",
        provenance: "in_material",
        level: "high",
        evidence: [
          {
            source: "text",
            excerpt: "cán bộ công an điều tra", // Hợp lệ
          },
        ],
      },
      impersonated_organization: {
        value: "Cục CSĐT Giả Mạo",
        provenance: "in_material",
        level: "high",
        evidence: [
          {
            source: "text",
            excerpt: "Tổ chức này không hề có trong bài báo cáo", // Bằng chứng chế tạo / không có trong rawText
          },
        ],
      },
      requested_action: {
        value: "transfer_money",
        provenance: "in_material",
        level: "high",
        evidence: [
          {
            source: "text",
            excerpt: "chuyển khoản 50,000,000 VND",
          },
        ],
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
        evidence: [
          {
            source: "text",
            excerpt: "ngân hàng DEMO-BANK",
          },
        ],
      },
      scenario_steps: {
        value: ["Gọi điện đe dọa", "Đòi chuyển tiền"],
        provenance: "reporter_statement",
        level: "medium",
        evidence: [],
      },
      url_pattern: {
        value: "kiemtra-hoso.example",
        provenance: "in_material",
        level: "high",
        evidence: [
          {
            source: "text",
            excerpt: "link kiemtra-hoso.example",
          },
        ],
      },
      distinctive_markers: {
        value: null,
        provenance: "inferred",
        level: "low",
        evidence: [],
      },
      scenario_family: "police_impersonation",
    };

    it("Giữ lại các evidence nguyên văn và loại bỏ evidence chế tạo, hạ level xuống low", () => {
      const validated = validateProfileEvidence(mockTacticProfile, sampleReportText);

      // impersonated_role có excerpt hợp lệ -> giữ nguyên level high
      expect(validated.impersonated_role.evidence.length).toBe(1);
      expect(validated.impersonated_role.level).toBe("high");

      // impersonated_organization có excerpt giả -> bị lọc mất evidence và hạ level xuống low
      expect(validated.impersonated_organization.evidence.length).toBe(0);
      expect(validated.impersonated_organization.level).toBe("low");
      expect(validated.impersonated_organization.provenance).toBe("inferred");
    });

    it("Không loại bỏ toàn bộ ca nếu chỉ có một vài trường có evidence không kiểm chứng được", () => {
      const mockResult: CaseExtractionResult = {
        summary: "Vụ án giả công an",
        amount_vnd: 50000000,
        transaction_time: "2026-11-20T09:30:00Z",
        entities: [],
        tactic_profile: mockTacticProfile,
      };

      const validatedResult = validateExtractionResult(mockResult, sampleReportText);
      expect(validatedResult.summary).toBe("Vụ án giả công an");
      expect(validatedResult.amount_vnd).toBe(50000000);
      expect(validatedResult.tactic_profile.scenario_family).toBe("police_impersonation");
      expect(validatedResult.tactic_profile.impersonated_role.level).toBe("high");
    });
  });
});
