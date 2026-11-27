import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  TacticProfileSchema,
  TACTIC_PROFILE_SCHEMA_VERSION,
  SlugSchema,
} from "../lib/ai/schemas/tactic-profile";
import { toSlug, SLUG_REGEX } from "../lib/ai/schemas/vocab";
import { CaseExtractionResultSchema } from "../lib/ai/schemas/extraction";

describe("Tactic Profile Schema & Vocab Normalization (Task T5)", () => {
  describe("Schema Version Constant", () => {
    it("xuất đúng hằng số TACTIC_PROFILE_SCHEMA_VERSION", () => {
      expect(TACTIC_PROFILE_SCHEMA_VERSION).toBe("tactic-profile.v1");
    });
  });

  describe("Slug validation & toSlug helper", () => {
    it("chấp nhận slug hợp lệ ^[a-z0-9_]+$", () => {
      expect(SlugSchema.safeParse("police_officer").success).toBe(true);
      expect(SlugSchema.safeParse("transfer_money_vip1").success).toBe(true);
      expect(SlugSchema.safeParse("telegram").success).toBe(true);
      expect(SlugSchema.safeParse("bank_transfer").success).toBe(true);
    });

    it("từ chối slug chứa chữ hoa, khoảng trắng, hoặc ký tự đặc biệt", () => {
      expect(SlugSchema.safeParse("Police_Officer").success).toBe(false);
      expect(SlugSchema.safeParse("transfer money").success).toBe(false);
      expect(SlugSchema.safeParse("telegram-app").success).toBe(false);
      expect(SlugSchema.safeParse("công_an").success).toBe(false);
      expect(SlugSchema.safeParse("").success).toBe(false);
    });

    it("toSlug chuẩn hóa chuỗi tự do tiếng Việt hoặc chữ hoa thành slug hợp lệ", () => {
      expect(toSlug("Police Officer")).toBe("police_officer");
      expect(toSlug("Công An Điều Tra")).toBe("cong_an_dieu_tra");
      expect(toSlug("Telegram App - 2026")).toBe("telegram_app_2026");
      expect(toSlug("  Chuyển tiền qua QR  ")).toBe("chuyen_tien_qua_qr");
      expect(toSlug("")).toBeNull();
      expect(toSlug(null)).toBeNull();
    });
  });

  describe("Valid Fixtures for 3 Scenario Families", () => {
    it("pass profile cho họ police_impersonation", () => {
      const fixturePath = path.resolve(__dirname, "./fixtures/tactic-profile-police.json");
      const content = JSON.parse(fs.readFileSync(fixturePath, "utf-8"));
      const result = TacticProfileSchema.safeParse(content);
      expect(result.success).toBe(true);
    });

    it("pass profile cho họ investment_or_job", () => {
      const fixturePath = path.resolve(__dirname, "./fixtures/tactic-profile-job.json");
      const content = JSON.parse(fs.readFileSync(fixturePath, "utf-8"));
      const result = TacticProfileSchema.safeParse(content);
      expect(result.success).toBe(true);
    });

    it("pass profile cho họ fake_receipt", () => {
      const fixturePath = path.resolve(__dirname, "./fixtures/tactic-profile-receipt.json");
      const content = JSON.parse(fs.readFileSync(fixturePath, "utf-8"));
      const result = TacticProfileSchema.safeParse(content);
      expect(result.success).toBe(true);
    });
  });

  describe("Invalid Profiles Rejection", () => {
    const validBase = {
      attack_vector: { value: "call", provenance: "in_material", level: "high", evidence: [] },
      impersonated_role: { value: "police_officer", provenance: "in_material", level: "high", evidence: [] },
      impersonated_organization: { value: "Công an", provenance: "in_material", level: "high", evidence: [] },
      requested_action: { value: "transfer_money", provenance: "in_material", level: "high", evidence: [] },
      requested_tool: { value: "fake_app", provenance: "in_material", level: "high", evidence: [] },
      payment_channel: { value: "bank_transfer", provenance: "in_material", level: "high", evidence: [] },
      scenario_steps: { value: ["b1"], provenance: "in_material", level: "high", evidence: [] },
      url_pattern: { value: "web.example", provenance: "in_material", level: "high", evidence: [] },
      distinctive_markers: { value: ["m1"], provenance: "in_material", level: "high", evidence: [] },
      scenario_family: "police_impersonation",
    };

    it("từ chối khi slug của trường bị sai định dạng", () => {
      const invalid = {
        ...validBase,
        impersonated_role: {
          value: "Cán Bộ Công An", // Không phải slug
          provenance: "in_material",
          level: "high",
          evidence: [],
        },
      };
      const res = TacticProfileSchema.safeParse(invalid);
      expect(res.success).toBe(false);
    });

    it("từ chối khi thiếu provenance", () => {
      const invalid = {
        ...validBase,
        attack_vector: {
          value: "call",
          // thiếu provenance
          level: "high",
          evidence: [],
        },
      };
      const res = TacticProfileSchema.safeParse(invalid);
      expect(res.success).toBe(false);
    });

    it("từ chối khi value là null nhưng level đặt là high (ràng buộc toàn vẹn)", () => {
      const invalid = {
        ...validBase,
        requested_tool: {
          value: null,
          provenance: "in_material",
          level: "high", // Mâu thuẫn: null value không thể có level high
          evidence: [],
        },
      };
      const res = TacticProfileSchema.safeParse(invalid);
      expect(res.success).toBe(false);
    });

    it("từ chối khi level chứa điểm số tự khai hoặc không thuộc enum high|medium|low", () => {
      const invalid = {
        ...validBase,
        attack_vector: {
          value: "call",
          provenance: "in_material",
          level: "0.95", // Điểm số tự khai không được phép
          evidence: [],
        },
      };
      const res = TacticProfileSchema.safeParse(invalid);
      expect(res.success).toBe(false);
    });
  });

  describe("Integration with Seed Data and CaseExtractionResultSchema", () => {
    it("mọi ca trong data/seed/cases.seed.json đều parse qua TacticProfileSchema thành công", () => {
      const seedPath = path.resolve(__dirname, "../../data/seed/cases.seed.json");
      const cases = JSON.parse(fs.readFileSync(seedPath, "utf-8"));
      expect(cases.length).toBeGreaterThan(0);

      for (const c of cases) {
        const parsed = TacticProfileSchema.safeParse(c.tactic_profile);
        expect(parsed.success).toBe(true);
      }
    });

    it("CaseExtractionResultSchema validate thành công đầu ra trích xuất hoàn chỉnh", () => {
      const extraction = {
        summary: "Mạo danh công an đòi tiền",
        amount_vnd: 20000000,
        transaction_time: "2026-11-20T10:00:00Z",
        entities: [
          {
            type: "account",
            value_raw: "0123456789",
            value_normalized: "DEMO-ACC-01",
            confidence_level: "high",
          },
        ],
        tactic_profile: validBase,
      };

      const res = CaseExtractionResultSchema.safeParse(extraction);
      expect(res.success).toBe(true);
    });
  });
});
