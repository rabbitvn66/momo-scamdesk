import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  isSyntheticIdentifier,
  validateSeedCase,
  transformSeedCase,
  generateDeterministicUuid,
  RawSeedCase,
} from "../lib/seed/loader";
import {
  CASE_SOURCES,
  CASE_STATUSES,
  CASE_OUTCOMES,
  ENTITY_TYPES,
  CONFIRMED_BY_TYPES,
  EVIDENCE_SOURCES,
  EVIDENCE_PROVENANCES,
  EVIDENCE_LEVELS,
  LINK_STATUSES,
  PACKAGE_RECIPIENTS,
  PACKAGE_STATUSES,
  AUDIT_ACTORS,
  SIM_VARIANT_TYPES,
  EVAL_LABELS,
  EVAL_SPLITS,
} from "../lib/db/schema";
import { EXPECTED_TABLES, EXPECTED_CHECK_CONSTRAINTS } from "../../scripts/db-verify";

describe("Seed Synthetic Loader & Schema Enums (T4b)", () => {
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

  describe("Deterministic ID Generation (idempotency)", () => {
    it("sinh UUID xác định, nhất quán khi gọi nhiều lần với cùng input", () => {
      const id1 = generateDeterministicUuid("case-123", "entity:account:DEMO-ACC-1");
      const id2 = generateDeterministicUuid("case-123", "entity:account:DEMO-ACC-1");
      const id3 = generateDeterministicUuid("case-123", "entity:account:DEMO-ACC-2");

      expect(id1).toBe(id2);
      expect(id1).not.toBe(id3);
      // Kiểm tra định dạng UUID 8-4-4-4-12
      expect(id1).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    });
  });

  describe("Enum Constants Matching docs/08 mục 3", () => {
    it("tập giá trị enum khớp 100% với tài liệu đặc tả thiết kế", () => {
      expect(CASE_SOURCES).toEqual(["reporter", "seed", "sim"]);
      expect(CASE_STATUSES).toEqual(["processing", "needs_confirmation", "ready", "in_progress", "closed", "degraded"]);
      expect(CASE_OUTCOMES).toEqual(["confirmed_scam", "not_scam", "unknown"]);
      expect(ENTITY_TYPES).toEqual(["account", "phone", "url", "domain"]);
      expect(CONFIRMED_BY_TYPES).toEqual(["reporter", "analyst"]);
      expect(EVIDENCE_SOURCES).toEqual(["text", "file"]);
      expect(EVIDENCE_PROVENANCES).toEqual(["in_material", "reporter_statement", "inferred"]);
      expect(EVIDENCE_LEVELS).toEqual(["high", "medium", "low"]);
      expect(LINK_STATUSES).toEqual(["suspected_link", "confirmed_link", "rejected_link", "removed_link"]);
      expect(PACKAGE_RECIPIENTS).toEqual(["risk_lead", "legal"]);
      expect(PACKAGE_STATUSES).toEqual(["draft", "reviewed", "exported"]);
      expect(AUDIT_ACTORS).toEqual(["ai", "analyst", "reporter", "system"]);
      expect(SIM_VARIANT_TYPES).toEqual(["base", "hard_positive", "hard_negative", "easy_negative"]);
      expect(EVAL_LABELS).toEqual(["same_campaign", "different_campaign", "uncertain"]);
      expect(EVAL_SPLITS).toEqual(["dev", "holdout"]);
    });

    it("toàn bộ 12 bảng cốt lõi và 15 CHECK constraints được định nghĩa trong danh sách kiểm tra", () => {
      expect(EXPECTED_TABLES.length).toBe(12);
      expect(EXPECTED_CHECK_CONSTRAINTS.length).toBe(15);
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

    it("chuyển đổi thành công ca hợp lệ và tạo deterministic ID cho entities và evidence_refs", () => {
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

      const result1 = transformSeedCase(validCase);
      const result2 = transformSeedCase(validCase);

      expect(result1.caseRecord.is_synthetic).toBe(true);
      expect(result1.caseRecord.source).toBe("seed");
      expect(result1.caseRecord.status).toBe("ready");
      expect(result1.caseRecord.urgency_score).toBe(8.5);

      expect(result1.entities).toHaveLength(2);
      expect(result1.entities[0].value_masked).toBeDefined();
      expect(result1.entities[0].confirmed_by).toBe("analyst");

      // ID phải deterministic
      expect(result1.entities[0].id).toBe(result2.entities[0].id);
      expect(result1.evidenceRefs[0].id).toBe(result2.evidenceRefs[0].id);

      expect(result1.evidenceRefs.length).toBeGreaterThan(0);
      expect(result1.evidenceRefs[0].verified_verbatim).toBe(true);
      expect(result1.evidenceRefs[0].case_id).toBe(validCase.id);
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
