import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";
import { buildPackageInput } from "../lib/packages/input";
import { draftActionPackage } from "../lib/ai/package";
import { TacticProfile } from "../lib/ai/schemas/tactic-profile";
import { NextRequest } from "next/server";

// Mock dependencies cho API routes
vi.mock("../lib/auth/session", () => ({
  getSession: vi.fn(),
  requireAnalyst: vi.fn(),
}));

vi.mock("../lib/audit", () => ({
  audit: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../lib/ai/adapter", () => ({
  generateStructured: vi.fn(),
}));

vi.mock("../lib/db/queries/cases", () => ({
  getCaseById: vi.fn(),
}));

vi.mock("../lib/db/queries/entities", () => ({
  getEntitiesByCaseId: vi.fn().mockResolvedValue([]),
}));

vi.mock("../lib/db/queries/evidence", () => ({
  getEvidenceByCaseId: vi.fn().mockResolvedValue([]),
}));

vi.mock("../lib/db/queries/links", () => ({
  getLinksForCase: vi.fn().mockResolvedValue([]),
}));

vi.mock("../lib/db/queries/packages", () => ({
  getPackagesByCaseId: vi.fn().mockResolvedValue([]),
  getPackageById: vi.fn(),
  countPackagesByCaseAndRecipient: vi.fn().mockResolvedValue(0),
  insertPackage: vi.fn().mockResolvedValue("00000000-0000-4000-8000-000000000001"),
  updatePackageStatus: vi.fn().mockResolvedValue(undefined),
}));

import { getSession } from "../lib/auth/session";
import { getCaseById } from "../lib/db/queries/cases";
import { getPackageById, updatePackageStatus, countPackagesByCaseAndRecipient } from "../lib/db/queries/packages";
import { generateStructured } from "../lib/ai/adapter";
import { audit } from "../lib/audit";
import { POST as postPackagesRoute } from "../app/api/cases/[id]/packages/route";
import { PATCH as patchPackageRoute } from "../app/api/cases/[id]/packages/[pid]/route";

const dummyProfile: TacticProfile = {
  attack_vector: { value: "call", provenance: "in_material", level: "high", evidence: [] },
  impersonated_role: { value: "police_officer", provenance: "in_material", level: "high", evidence: [] },
  impersonated_organization: { value: "Cục Cảnh sát hình sự", provenance: "in_material", level: "high", evidence: [] },
  requested_action: { value: "transfer_money", provenance: "in_material", level: "high", evidence: [] },
  requested_tool: { value: "fake_portal", provenance: "in_material", level: "medium", evidence: [] },
  payment_channel: { value: "bank_transfer", provenance: "in_material", level: "high", evidence: [] },
  scenario_steps: { value: ["b1", "b2"], provenance: "in_material", level: "high", evidence: [] },
  url_pattern: { value: "kiemtra.example", provenance: "in_material", level: "high", evidence: [] },
  distinctive_markers: { value: ["DEMO-MARKER"], provenance: "in_material", level: "high", evidence: [] },
  scenario_family: "police_impersonation",
};

describe("T4: Owner Action Package", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("1. Kiểm tra tĩnh (Static Security Check): Tuyệt đối không gửi ra ngoài", () => {
    it("src/lib/packages và route packages không import fetch, axios hay nodemailer", () => {
      const forbiddenTokens = ["nodemailer", "axios", "fetch(", "http.request", "https.request", "sendgrid", "resend"];
      const filesToCheck = [
        path.join(process.cwd(), "src/lib/packages/templates.ts"),
        path.join(process.cwd(), "src/lib/packages/input.ts"),
        path.join(process.cwd(), "src/lib/ai/package.ts"),
        path.join(process.cwd(), "src/lib/db/queries/packages.ts"),
        path.join(process.cwd(), "src/app/api/cases/[id]/packages/route.ts"),
        path.join(process.cwd(), "src/app/api/cases/[id]/packages/[pid]/route.ts"),
      ];

      for (const filePath of filesToCheck) {
        if (!fs.existsSync(filePath)) continue;
        const content = fs.readFileSync(filePath, "utf-8");
        for (const token of forbiddenTokens) {
          expect(content.includes(token), `File ${filePath} không được chứa token '${token}'`).toBe(false);
        }
      }
    });
  });

  describe("2. buildPackageInput: Chỉ lọc confirmed_link và che định danh", () => {
    it("chỉ đưa confirmed_link vào input gửi LLM, loại bỏ suspected/rejected/removed", () => {
      const caseRow = {
        id: "case-01",
        summary: "Ca lừa đảo mẫu",
        tactic_profile: dummyProfile,
        scenario_family: "police_impersonation",
        amount_vnd: 50000000,
        transaction_time: new Date(),
      };

      const links = [
        { status: "confirmed_link", case_a: "case-01", case_b: "case-02", score: 0.9 },
        { status: "suspected_link", case_a: "case-01", case_b: "case-03", score: 0.7 },
        { status: "rejected_link", case_a: "case-01", case_b: "case-04", score: 0.2 },
        { status: "removed_link", case_a: "case-01", case_b: "case-05", score: 0.1 },
      ];

      const entities = [
        { type: "account", value_masked: "123***789", bank: "Vietcombank" },
        { type: "phone", value_masked: "091***78" },
      ];

      const evidence = [
        { field_path: "attack_vector", source: "text", excerpt: "Đoạn trích chứng cứ" },
      ];

      const input = buildPackageInput({
        recipient: "risk_lead",
        caseRow,
        entities,
        evidence,
        links,
      });

      // Kiểm tra chỉ có 1 confirmed link
      expect(input.confirmed_links).toHaveLength(1);
      expect(input.confirmed_links[0].other_case_id).toBe("case-02");
      expect(input.confirmed_links[0].status).toBe("confirmed_link");

      // Kiểm tra entities là masked
      expect(input.entities_masked[0].value_masked).toBe("123***789");

      // Kiểm tra redacted_fields do code tạo
      expect(input.redacted_fields.length).toBeGreaterThan(0);
      expect(input.redacted_fields.some((r) => r.includes("tài khoản"))).toBe(true);
    });
  });

  describe("3. draftActionPackage: Thẩm tra code, missing_fields & fallback degraded", () => {
    it("code bổ sung missing_fields khi LLM trả thiếu required_fields của mẫu", async () => {
      const builtInput = buildPackageInput({
        recipient: "legal",
        caseRow: {
          id: "case-01",
          summary: "Tóm tắt",
          tactic_profile: dummyProfile,
          scenario_family: "police_impersonation",
          amount_vnd: 1000000,
          transaction_time: null,
        },
        entities: [],
        evidence: [],
        links: [],
      });

      // Giả lập LLM trả về thiếu trường required "evidence_summary" (mảng rỗng)
      vi.mocked(generateStructured).mockResolvedValueOnce({
        success: true,
        cached: false,
        degraded: false,
        data: {
          title: "Bản nháp",
          recipient_label: "Legal",
          executive_summary: "Tóm tắt ngắn",
          facts_established: ["Dữ kiện 1"],
          evidence_summary: [], // THIẾU
          recommended_actions: ["Đề xuất 1"],
          missing_fields: [],
          redacted_fields: [],
          disclaimer: "Tài liệu minh họa do AI hỗ trợ soạn thảo",
        },
      });

      const result = await draftActionPackage(builtInput);

      // Code phát hiện thiếu evidence_summary và tự thêm vào missing_fields
      expect(result.missing_fields.some((m) => m.includes("evidence_summary"))).toBe(true);
      expect(result.disclaimer.includes("illustrative")).toBe(true);
    });

    it("khi LLM degraded: không throw, tự động tạo bản nháp fallback từ khung mẫu xác định", async () => {
      const builtInput = buildPackageInput({
        recipient: "risk_lead",
        caseRow: {
          id: "case-01",
          summary: "Ca mạo danh công an",
          tactic_profile: dummyProfile,
          scenario_family: "police_impersonation",
          amount_vnd: 20000000,
          transaction_time: new Date(),
        },
        entities: [{ type: "account", value_masked: "DEMO-ACC-01" }],
        evidence: [{ field_path: "facts", source: "text", excerpt: "Có chứng cứ" }],
        links: [],
      });

      // Giả lập LLM trả về degraded (success: false)
      vi.mocked(generateStructured).mockResolvedValueOnce({
        success: false,
        data: null,
        degraded: true,
        error: "Quota exceeded or network error",
      });

      const fallbackDraft = await draftActionPackage(builtInput);

      expect(fallbackDraft).toBeDefined();
      expect(fallbackDraft.title.includes("Khuyến nghị Kiểm soát Rủi ro")).toBe(true);
      expect(fallbackDraft.facts_established.length).toBeGreaterThan(0);
      expect(fallbackDraft.missing_fields.some((m) => m.includes("AI tạm thời gián đoạn"))).toBe(true);
      expect(fallbackDraft.disclaimer.includes("illustrative")).toBe(true);
    });
  });

  describe("4. API Routes: /api/cases/[id]/packages & [pid]", () => {
    const caseId = "00000000-0000-4000-8000-000000000011";
    const packageId = "00000000-0000-4000-8000-000000000022";

    it("POST từ chối khi chưa đăng nhập analyst (401)", async () => {
      vi.mocked(getSession).mockResolvedValueOnce({ role: "anonymous" });
      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}/packages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ recipient: "risk_lead" }),
      });

      const res = await postPackagesRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(401);
    });

    it("POST từ chối khi vượt quá giới hạn 3 bản nháp/người nhận (429)", async () => {
      vi.mocked(getSession).mockResolvedValueOnce({ role: "analyst", userId: "analyst-01" });
      vi.mocked(getCaseById).mockResolvedValueOnce({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "ready",
        raw_text: "test",
        summary: "test",
        tactic_profile: dummyProfile,
        scenario_family: "police_impersonation",
        amount_vnd: null,
        transaction_time: null,
        field_state: null,
        urgency_score: null,
        owner: null,
        due_at: null,
        outcome: null,
        prompt_version: null,
        model_name: null,
        created_at: new Date(),
        updated_at: new Date(),
        closed_at: null,
      });

      // Đã có 3 bản nháp trước đó
      vi.mocked(countPackagesByCaseAndRecipient).mockResolvedValueOnce(3);

      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}/packages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ recipient: "risk_lead" }),
      });

      const res = await postPackagesRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(429);
      const json = await res.json();
      expect(json.error.code).toBe("rate_limited");
    });

    it("POST tạo bản nháp thành công và ghi audit 'create_package'", async () => {
      vi.mocked(getSession).mockResolvedValueOnce({ role: "analyst", userId: "analyst-01" });
      vi.mocked(getCaseById).mockResolvedValueOnce({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "ready",
        raw_text: "test",
        summary: "test",
        tactic_profile: dummyProfile,
        scenario_family: "police_impersonation",
        amount_vnd: 10000000,
        transaction_time: null,
        field_state: null,
        urgency_score: null,
        owner: null,
        due_at: null,
        outcome: null,
        prompt_version: null,
        model_name: null,
        created_at: new Date(),
        updated_at: new Date(),
        closed_at: null,
      });

      vi.mocked(countPackagesByCaseAndRecipient).mockResolvedValueOnce(1);
      vi.mocked(generateStructured).mockResolvedValueOnce({
        success: true,
        cached: false,
        degraded: false,
        data: {
          title: "Bản nháp",
          recipient_label: "Risk Lead",
          executive_summary: "Tóm tắt",
          facts_established: ["Dữ kiện 1"],
          evidence_summary: ["Bằng chứng 1"],
          recommended_actions: ["Đề xuất 1"],
          missing_fields: [],
          redacted_fields: [],
          disclaimer: "illustrative",
        },
      });

      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}/packages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ recipient: "risk_lead" }),
      });

      const res = await postPackagesRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.status).toBe("draft");
      expect(json.template_label).toBe("illustrative");

      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({
          actor: "analyst",
          action: "create_package",
          targetType: "owner_action_package",
        })
      );
    });

    it("PATCH chuyển trạng thái hợp lệ: draft -> reviewed -> exported và ghi audit tương ứng", async () => {
      vi.mocked(getSession).mockResolvedValue({ role: "analyst", userId: "analyst-01" });

      // Lần 1: draft -> reviewed
      vi.mocked(getPackageById).mockResolvedValueOnce({
        id: packageId,
        case_id: caseId,
        recipient: "risk_lead",
        template_id: "tpl_risk_lead_v1",
        template_label: "illustrative",
        content: {},
        missing_fields: [],
        redactions: [],
        status: "draft",
        created_by: "analyst-01",
        reviewed_by: null,
        created_at: new Date(),
      });

      const reqReview = new NextRequest(`http://localhost:3000/api/cases/${caseId}/packages/${packageId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "reviewed" }),
      });

      const resReview = await patchPackageRoute(reqReview, {
        params: Promise.resolve({ id: caseId, pid: packageId }),
      });

      expect(resReview.status).toBe(200);
      expect((await resReview.json()).status).toBe("reviewed");
      expect(updatePackageStatus).toHaveBeenCalledWith(
        packageId,
        expect.objectContaining({ status: "reviewed", reviewed_by: "analyst-01" })
      );
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "review_package",
          targetId: packageId,
        })
      );

      // Lần 2: reviewed -> exported
      vi.mocked(getPackageById).mockResolvedValueOnce({
        id: packageId,
        case_id: caseId,
        recipient: "risk_lead",
        template_id: "tpl_risk_lead_v1",
        template_label: "illustrative",
        content: {},
        missing_fields: [],
        redactions: [],
        status: "reviewed",
        created_by: "analyst-01",
        reviewed_by: "analyst-01",
        created_at: new Date(),
      });

      const reqExport = new NextRequest(`http://localhost:3000/api/cases/${caseId}/packages/${packageId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "exported" }),
      });

      const resExport = await patchPackageRoute(reqExport, {
        params: Promise.resolve({ id: caseId, pid: packageId }),
      });

      expect(resExport.status).toBe(200);
      expect((await resExport.json()).status).toBe("exported");
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "export_package",
          targetId: packageId,
        })
      );
    });

    it("PATCH từ chối chuyển trạng thái nhảy cóc (draft -> exported) hoặc chuyển lùi (400)", async () => {
      vi.mocked(getSession).mockResolvedValueOnce({ role: "analyst", userId: "analyst-01" });
      vi.mocked(getPackageById).mockResolvedValueOnce({
        id: packageId,
        case_id: caseId,
        recipient: "risk_lead",
        template_id: "tpl_risk_lead_v1",
        template_label: "illustrative",
        content: {},
        missing_fields: [],
        redactions: [],
        status: "draft",
        created_by: "analyst-01",
        reviewed_by: null,
        created_at: new Date(),
      });

      const reqInvalid = new NextRequest(`http://localhost:3000/api/cases/${caseId}/packages/${packageId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "exported" }), // Nhảy cóc bỏ qua reviewed
      });

      const resInvalid = await patchPackageRoute(reqInvalid, {
        params: Promise.resolve({ id: caseId, pid: packageId }),
      });

      expect(resInvalid.status).toBe(400);
      const json = await resInvalid.json();
      expect(json.error.code).toBe("invalid_input");
    });
  });
});
