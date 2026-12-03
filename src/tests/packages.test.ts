import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";
import { buildPackageInput, maskKnownIdentifiers } from "../lib/packages/input";
import { draftActionPackage } from "../lib/ai/package";
import { TacticProfile } from "../lib/ai/schemas/tactic-profile";
import { CaseStatus } from "../lib/db/schema";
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
  mutatePackage: vi.fn(),
}));

import { getSession } from "../lib/auth/session";
import { getCaseById } from "../lib/db/queries/cases";
import { getPackageById, countPackagesByCaseAndRecipient } from "../lib/db/queries/packages";
import { generateStructured } from "../lib/ai/adapter";
import { GET as getPackagesRoute, POST as postPackagesRoute } from "../app/api/cases/[id]/packages/route";
import { GET as getPackageByIdRoute, PATCH as patchPackageRoute } from "../app/api/cases/[id]/packages/[pid]/route";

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

  describe("2. maskKnownIdentifiers & buildPackageInput (Bảo mật định danh)", () => {
    it("maskKnownIdentifiers thay thế mọi lần xuất hiện của số tài khoản/SĐT (kể cả dạng bỏ chấm/khoảng trắng)", () => {
      const entities = [
        { value_normalized: "0912345678", value_masked: "091***5678" },
        { value_normalized: "1234.567.890", value_masked: "123***7890" },
      ];

      const text = "Đối tượng dùng SĐT 0912345678 yêu cầu gửi tiền vào STK 1234567890 hoặc 1234.567.890 ngay";
      const masked = maskKnownIdentifiers(text, entities);

      expect(masked.includes("0912345678")).toBe(false);
      expect(masked.includes("1234567890")).toBe(false);
      expect(masked.includes("1234.567.890")).toBe(false);
      expect(masked.includes("091***5678")).toBe(true);
      expect(masked.includes("123***7890")).toBe(true);
    });

    it("evidence_excerpts và case_summary chứa số tài khoản/SĐT đầy đủ được che trong input gửi LLM", () => {
      const caseRow = {
        id: "case-01",
        summary: "Nạn nhân gửi 50 triệu vào tài khoản 9876543210 sau khi nhận cuộc gọi từ 0987654321",
        tactic_profile: dummyProfile,
        scenario_family: "police_impersonation",
        amount_vnd: 50000000,
        transaction_time: new Date(),
      };

      const entities = [
        { type: "account", value_normalized: "9876543210", value_masked: "987***3210", bank: "Vietcombank" },
        { type: "phone", value_normalized: "0987654321", value_masked: "098***4321" },
      ];

      const evidence = [
        { field_path: "attack_vector", source: "text", verified_verbatim: true, excerpt: "Đối tượng gọi từ 0987654321 đòi chuyển vào 9876543210" },
      ];

      const input = buildPackageInput({
        recipient: "risk_lead",
        caseRow,
        entities,
        evidence,
        links: [],
      });

      // Kiểm tra trong case_summary và evidence_excerpts không còn số đầy đủ
      expect(input.case_summary.includes("9876543210")).toBe(false);
      expect(input.case_summary.includes("0987654321")).toBe(false);
      expect(input.evidence_excerpts[0].includes("9876543210")).toBe(false);
      expect(input.evidence_excerpts[0].includes("0987654321")).toBe(false);

      expect(input.case_summary.includes("987***3210")).toBe(true);
      expect(input.case_summary.includes("098***4321")).toBe(true);
    });

    it("redacted_fields suy ra từ entities THỰC SỰ có trong ca: ca không có phone thì không ghi 'số điện thoại đã che'", () => {
      const caseRow = {
        id: "case-01",
        summary: "Chỉ có tài khoản ngân hàng",
        tactic_profile: dummyProfile,
        scenario_family: "fake_receipt",
        amount_vnd: 1000000,
        transaction_time: null,
      };

      // Chỉ có account, không có phone hay url
      const entities = [
        { type: "account", value_normalized: "1122334455", value_masked: "112***4455" },
      ];

      const input = buildPackageInput({
        recipient: "risk_lead",
        caseRow,
        entities,
        evidence: [],
        links: [],
      });

      expect(input.redacted_fields.some((r) => r.includes("tài khoản"))).toBe(true);
      expect(input.redacted_fields.some((r) => r.includes("điện thoại"))).toBe(false);
      expect(input.redacted_fields.some((r) => r.includes("URL"))).toBe(false);
    });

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

      const input = buildPackageInput({
        recipient: "risk_lead",
        caseRow,
        entities: [],
        evidence: [],
        links,
      });

      expect(input.confirmed_links).toHaveLength(1);
      expect(input.confirmed_links[0].other_case_id).toBe("case-02");
    });
  });

  describe("3. draftActionPackage: Quét lại content cuối và xử lý degraded", () => {
    it("nếu LLM mock trả về chuỗi chứa số tài khoản/SĐT đầy đủ -> tự động bị che trong content cuối", async () => {
      const identifiers = [
        { value_normalized: "0912345678", value_masked: "091***5678" },
        { value_normalized: "1234567890", value_masked: "123***7890" },
      ];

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
        entities: [
          { type: "account", value_normalized: "1234567890", value_masked: "123***7890" },
          { type: "phone", value_normalized: "0912345678", value_masked: "091***5678" },
        ],
        evidence: [{ field_path: "report", source: "text", provenance: "reported", verified_verbatim: true, excerpt: "Người gửi đã báo cuộc gọi lạ" }],
        links: [],
      });

      // Giả lập LLM vô tình chép lại số đầy đủ vào facts_established và executive_summary
      vi.mocked(generateStructured).mockResolvedValueOnce({
        success: true,
        cached: false,
        degraded: false,
        data: {
          title: "Bản nháp",
          recipient_label: "Legal",
          executive_summary: "Nạn nhân đã chuyển tiền vào tài khoản 1234567890",
          facts_established: ["Đối tượng gọi từ số 0912345678 để ép nạn nhân chuyển tiền"],
          evidence_summary: ["Biên lai chuyển khoản"],
          recommended_actions: ["Đề xuất 1"],
          missing_fields: [],
          redacted_fields: [],
          disclaimer: "Tài liệu minh họa do AI hỗ trợ soạn thảo",
        },
      });

      const result = await draftActionPackage(builtInput, identifiers);

      // Số đầy đủ phải bị che lại trong content cuối
      expect(result.generation_mode).toBe("ai");
      expect(result.executive_summary.includes("1234567890")).toBe(false);
      expect(result.executive_summary.includes("123***7890")).toBe(true);

      expect(result.facts_established.join(" ")).not.toContain("0912345678");
      expect(result.facts_established.join(" ")).toContain("091***5678");
      expect(result.evidence_summary).toEqual(["Trích đoạn văn bản đã đối chiếu (đã che): \"Người gửi đã báo cuộc gọi lạ\""]);
      expect(result.evidence_summary.join(" ")).not.toContain("Biên lai chuyển khoản");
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
        evidence: [{ field_path: "facts", source: "text", verified_verbatim: true, excerpt: "Có chứng cứ" }],
        links: [],
      });

      vi.mocked(generateStructured).mockResolvedValueOnce({
        success: false,
        data: null,
        degraded: true,
        error: "Quota exceeded",
      });

      const fallbackDraft = await draftActionPackage(builtInput, []);

      expect(fallbackDraft).toBeDefined();
      expect(fallbackDraft.title).toContain("Đề nghị rà soát và kiểm soát rủi ro");
      expect(fallbackDraft.generation_mode).toBe("fallback");
      expect(fallbackDraft.missing_fields.some((m) => m.includes("AI tạm thời gián đoạn"))).toBe(true);
      expect(fallbackDraft.disclaimer.includes("illustrative")).toBe(true);
    });
  });

  describe("4. API Routes: /api/cases/[id]/packages & [pid]", () => {
    const caseId = "00000000-0000-4000-8000-000000000011";
    const packageId = "00000000-0000-4000-8000-000000000022";

    it("GET và PATCH trả về 401 khi chưa đăng nhập analyst", async () => {
      vi.mocked(getSession).mockResolvedValue({ role: "anonymous" });

      // GET danh sách
      const reqGetList = new NextRequest(`http://localhost:3000/api/cases/${caseId}/packages`);
      const resGetList = await getPackagesRoute(reqGetList, { params: Promise.resolve({ id: caseId }) });
      expect(resGetList.status).toBe(401);

      // GET chi tiết
      const reqGetDetail = new NextRequest(`http://localhost:3000/api/cases/${caseId}/packages/${packageId}`);
      const resGetDetail = await getPackageByIdRoute(reqGetDetail, { params: Promise.resolve({ id: caseId, pid: packageId }) });
      expect(resGetDetail.status).toBe(401);

      // PATCH
      const reqPatch = new NextRequest(`http://localhost:3000/api/cases/${caseId}/packages/${packageId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "reviewed" }),
      });
      const resPatch = await patchPackageRoute(reqPatch, { params: Promise.resolve({ id: caseId, pid: packageId }) });
      expect(resPatch.status).toBe(401);
    });

    it("POST từ chối khi ca chưa được xác nhận (status ∈ processing|degraded|needs_confirmation) (400)", async () => {
      vi.mocked(getSession).mockResolvedValue({ role: "analyst", userId: "analyst-01" });

      const unconfirmedStatuses = ["processing", "degraded", "needs_confirmation"];

      for (const st of unconfirmedStatuses) {
        vi.mocked(getCaseById).mockResolvedValueOnce({
          id: caseId,
          source: "reporter",
          is_synthetic: true,
          status: st as CaseStatus,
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

        const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}/packages`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ recipient: "risk_lead" }),
        });

        const res = await postPackagesRoute(req, { params: Promise.resolve({ id: caseId }) });
        expect(res.status).toBe(400);
        const json = await res.json();
        expect(json.error.code).toBe("invalid_input");
        expect(json.error.message.includes("chưa được xác nhận")).toBe(true);
      }
    });

    it("POST từ chối khi vượt quá 3 bản nháp: trả 429 rate_limited thông báo rõ ràng", async () => {
      vi.mocked(getSession).mockResolvedValueOnce({ role: "analyst", userId: "analyst-01" });
      vi.mocked(getCaseById).mockResolvedValueOnce({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "ready", // Đã sẵn sàng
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
      expect(json.error.message.includes("đã đủ số bản nháp cho người nhận này")).toBe(true);
    });

    it("GET và PATCH kiểm tra package.case_id = id trong URL, sai trả 404 not_found", async () => {
      vi.mocked(getSession).mockResolvedValue({ role: "analyst", userId: "analyst-01" });
      vi.mocked(getCaseById).mockResolvedValue({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "ready",
        raw_text: "test",
        summary: "test",
        tactic_profile: null,
        scenario_family: null,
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

      // Package này thuộc về một ca khác ("case-other")
      vi.mocked(getPackageById).mockResolvedValue({
        id: packageId,
        case_id: "case-other",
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

      // GET [pid]
      const reqGet = new NextRequest(`http://localhost:3000/api/cases/${caseId}/packages/${packageId}`);
      const resGet = await getPackageByIdRoute(reqGet, { params: Promise.resolve({ id: caseId, pid: packageId }) });
      expect(resGet.status).toBe(404);
      expect((await resGet.json()).error.code).toBe("not_found");

      // PATCH [pid]
      const reqPatch = new NextRequest(`http://localhost:3000/api/cases/${caseId}/packages/${packageId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "reviewed" }),
      });
      const resPatch = await patchPackageRoute(reqPatch, { params: Promise.resolve({ id: caseId, pid: packageId }) });
      expect(resPatch.status).toBe(404);
      expect((await resPatch.json()).error.code).toBe("not_found");
    });
  });
});
