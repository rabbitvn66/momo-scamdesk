import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  isSyntheticIdentifier,
  validateSeedCase,
  transformSeedCase,
  RawSeedCase,
} from "../lib/seed/loader";

describe("Seed Synthetic Loader & Validator (T4)", () => {
  describe("isSyntheticIdentifier()", () => {
    it("chấp nhận account và phone có tiền tố DEMO", () => {
      expect(isSyntheticIdentifier("account", "DEMO-ACC-0012")).toBe(true);
      expect(isSyntheticIdentifier("account", "demo-bank-9999")).toBe(true);
      expect(isSyntheticIdentifier("phone", "DEMO-PHONE-0007")).toBe(true);
      expect(isSyntheticIdentifier("phone", "demo-0912345678")).toBe(true);
    });

    it("từ chối account và phone không có tiền tố DEMO", () => {
      expect(isSyntheticIdentifier("account", "0987654321")).toBe(false);
      expect(isSyntheticIdentifier("account", "ACC-123456")).toBe(false);
      expect(isSyntheticIdentifier("phone", "0901234567")).toBe(false);
      expect(isSyntheticIdentifier("phone", "+84901234567")).toBe(false);
    });

    it("chấp nhận domain và url có chứa đuôi .example", () => {
      expect(isSyntheticIdentifier("domain", "dvc-portal.example")).toBe(true);
      expect(isSyntheticIdentifier("domain", "sub.portal.example")).toBe(true);
      expect(isSyntheticIdentifier("url", "https://congan-xacthuc.example/login")).toBe(true);
      expect(isSyntheticIdentifier("url", "http://auth.bank.example?param=1")).toBe(true);
    });

    it("từ chối domain và url dùng tên miền thật", () => {
      expect(isSyntheticIdentifier("domain", "momo.vn")).toBe(false);
      expect(isSyntheticIdentifier("domain", "google.com")).toBe(false);
      expect(isSyntheticIdentifier("domain", "vietcombank.com.vn")).toBe(false);
      expect(isSyntheticIdentifier("url", "https://phishing.site/login")).toBe(false);
    });
  });

  describe("validateSeedCase() and transformSeedCase()", () => {
    it("từ chối ca có entity vi phạm quy tắc synthetic", () => {
      const invalidCase: RawSeedCase = {
        id: "c0000000-0000-0000-0000-000000000099",
        scenario_family: "police_impersonation",
        raw_text: "Test report raw text",
        summary: "Test summary",
        tactic_profile: {
          scenario_family: "police_impersonation",
          attack_vector: { value: "call", provenance: "in_material", level: "high", evidence: [] },
          impersonated_role: { value: "police", provenance: "in_material", level: "high", evidence: [] },
          impersonated_organization: { value: "Bộ Công An", provenance: "in_material", level: "high", evidence: [] },
          requested_action: { value: "transfer_money", provenance: "in_material", level: "high", evidence: [] },
          requested_tool: { value: "app_fake", provenance: "in_material", level: "high", evidence: [] },
          payment_channel: { value: "bank_transfer", provenance: "in_material", level: "high", evidence: [] },
          scenario_steps: { value: ["b1", "b2"], provenance: "in_material", level: "high", evidence: [] },
          url_pattern: { value: "https://congan.example", provenance: "in_material", level: "high", evidence: [] },
          distinctive_markers: { value: ["d1"], provenance: "in_material", level: "high", evidence: [] },
        },
        entities: [
          {
            type: "account",
            value_normalized: "REAL-BANK-123456", // Vi phạm vì không có DEMO
          },
        ],
      };

      expect(() => validateSeedCase(invalidCase)).toThrow(
        /Từ chối bản ghi seed.*vi phạm quy tắc synthetic/
      );
    });

    it("từ chối ca có url_pattern không thuộc domain .example", () => {
      const invalidCase: RawSeedCase = {
        id: "c0000000-0000-0000-0000-000000000098",
        scenario_family: "police_impersonation",
        raw_text: "Test report raw text",
        summary: "Test summary",
        tactic_profile: {
          scenario_family: "police_impersonation",
          attack_vector: { value: "call", provenance: "in_material", level: "high", evidence: [] },
          impersonated_role: { value: "police", provenance: "in_material", level: "high", evidence: [] },
          impersonated_organization: { value: "Bộ Công An", provenance: "in_material", level: "high", evidence: [] },
          requested_action: { value: "transfer_money", provenance: "in_material", level: "high", evidence: [] },
          requested_tool: { value: "app_fake", provenance: "in_material", level: "high", evidence: [] },
          payment_channel: { value: "bank_transfer", provenance: "in_material", level: "high", evidence: [] },
          scenario_steps: { value: ["b1", "b2"], provenance: "in_material", level: "high", evidence: [] },
          url_pattern: { value: "https://real-domain.com/phishing", provenance: "in_material", level: "high", evidence: [] },
          distinctive_markers: { value: ["d1"], provenance: "in_material", level: "high", evidence: [] },
        },
        entities: [],
      };

      expect(() => validateSeedCase(invalidCase)).toThrow(
        /không thuộc tên miền .example/
      );
    });

    it("chuyển đổi thành công ca hợp lệ và tạo evidence_refs chính xác", () => {
      const validCase: RawSeedCase = {
        id: "c0000000-0000-0000-0000-000000000097",
        scenario_family: "police_impersonation",
        raw_text: "Đối tượng gọi điện mạo danh cán bộ điều tra yêu cầu chuyển tiền vào DEMO-ACC-9999",
        summary: "Mạo danh công an điều tra",
        amount_vnd: 50000000,
        tactic_profile: {
          scenario_family: "police_impersonation",
          attack_vector: {
            value: "call",
            provenance: "in_material",
            level: "high",
            evidence: [{ excerpt: "gọi điện", source: "text" }],
          },
          impersonated_role: {
            value: "cán bộ điều tra",
            provenance: "in_material",
            level: "high",
            evidence: [{ excerpt: "cán bộ điều tra", source: "text" }],
          },
          impersonated_organization: {
            value: "Công an",
            provenance: "in_material",
            level: "high",
            evidence: [{ excerpt: "công an", source: "text" }],
          },
          requested_action: {
            value: "chuyển tiền giám định",
            provenance: "in_material",
            level: "high",
            evidence: [{ excerpt: "yêu cầu chuyển tiền", source: "text" }],
          },
          requested_tool: {
            value: "app_giam_dinh",
            provenance: "in_material",
            level: "medium",
            evidence: [],
          },
          payment_channel: {
            value: "bank_transfer",
            provenance: "in_material",
            level: "high",
            evidence: [],
          },
          scenario_steps: {
            value: ["gọi điện đe dọa", "chuyển tiền"],
            provenance: "in_material",
            level: "high",
            evidence: [],
          },
          url_pattern: {
            value: "https://bocongan.example",
            provenance: "in_material",
            level: "high",
            evidence: [],
          },
          distinctive_markers: {
            value: ["lệnh bắt giả"],
            provenance: "in_material",
            level: "medium",
            evidence: [],
          },
        },
        entities: [
          {
            type: "account",
            value_normalized: "DEMO-ACC-9999",
            bank: "DEMO-BANK",
          },
          {
            type: "phone",
            value_normalized: "DEMO-PHONE-8888",
          },
        ],
      };

      const result = transformSeedCase(validCase);
      expect(result.caseRecord.is_synthetic).toBe(true);
      expect(result.caseRecord.source).toBe("seed");
      expect(result.caseRecord.status).toBe("ready");
      expect(result.caseRecord.urgency_score).toBe(8.5);

      expect(result.entities).toHaveLength(2);
      expect(result.entities[0].value_masked).toBeDefined();
      expect(result.entities[0].confirmed_by).toBe("analyst");

      expect(result.evidenceRefs.length).toBeGreaterThan(0);
      expect(result.evidenceRefs[0].verified_verbatim).toBe(true);
      expect(result.evidenceRefs[0].case_id).toBe(validCase.id);
    });
  });

  describe("data/seed/cases.seed.json Invariant Check", () => {
    it("toàn bộ các ca trong data/seed/cases.seed.json đều hợp lệ và 100% synthetic", () => {
      const seedFile = path.resolve(__dirname, "../../data/seed/cases.seed.json");
      expect(fs.existsSync(seedFile)).toBe(true);

      const content = fs.readFileSync(seedFile, "utf-8");
      const cases: RawSeedCase[] = JSON.parse(content);

      expect(cases.length).toBeGreaterThan(0);

      for (const c of cases) {
        expect(() => {
          const transformed = transformSeedCase(c);
          expect(transformed.caseRecord.is_synthetic).toBe(true);
          expect(transformed.caseRecord.source).toBe("seed");
        }).not.toThrow();
      }
    });
  });
});
