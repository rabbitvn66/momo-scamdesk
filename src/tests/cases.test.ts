import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import crypto from "crypto";

// Mock dependencies
vi.mock("@/lib/auth/session", () => ({
  getSession: vi.fn(),
  requireAnalyst: vi.fn(),
}));

vi.mock("@/lib/ratelimit", () => ({
  hashIp: vi.fn((ip: string) => `hash_${ip}`),
  checkRateLimit: vi.fn(),
}));

vi.mock("@/lib/audit", () => ({
  audit: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/cases/process", () => ({
  processCase: vi.fn().mockResolvedValue(undefined),
  runMatchingAfterConfirm: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/cases/review", () => ({
  buildReporterReview: vi.fn(),
}));

vi.mock("@/lib/db/queries/cases", () => ({
  getCasesList: vi.fn(),
  getCasesQueue: vi.fn(),
  getCaseById: vi.fn().mockResolvedValue(null),
  getCaseAccessToken: vi.fn(),
  insertCase: vi.fn(),
  updateCaseAfterConfirm: vi.fn().mockResolvedValue(undefined),
  updateCaseAnalyst: vi.fn().mockResolvedValue(undefined),
  getLinkedCount: vi.fn().mockResolvedValue(0),
}));

vi.mock("@/lib/db/queries/caseFiles", () => ({
  insertCaseFile: vi.fn().mockResolvedValue(undefined),
  markAllExpiredFiles: vi.fn().mockResolvedValue(5),
  markCaseFilesExpired: vi.fn().mockResolvedValue(0),
  getCaseFilesForProcessing: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/lib/db/queries/entities", () => ({
  getEntitiesByCaseId: vi.fn().mockResolvedValue([]),
  updateEntityConfirmed: vi.fn().mockResolvedValue(undefined),
  insertEntities: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/db/queries/evidence", () => ({
  getEvidenceByCaseId: vi.fn().mockResolvedValue([]),
}));

import { POST as postCases, GET as getCases } from "@/app/api/cases/route";
import { GET as getCaseByIdRoute, PATCH as patchCaseByIdRoute } from "@/app/api/cases/[id]/route";
import { requireAnalyst, getSession } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/ratelimit";
import { getCaseById, getCaseAccessToken, insertCase, getCasesList, getCasesQueue } from "@/lib/db/queries/cases";
import { buildReporterReview } from "@/lib/cases/review";
import { getEntitiesByCaseId, insertEntities } from "@/lib/db/queries/entities";
import { audit } from "@/lib/audit";
import { cleanupExpiredFiles } from "../../scripts/cleanup-files";

describe("T2: Case Ingestion & Lifecycle API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Guards now run before DB reads; unused once-responses must not leak between tests.
    vi.mocked(getSession).mockReset().mockResolvedValue({ role: "anonymous" });
    vi.mocked(getCaseById).mockReset().mockResolvedValue(null);
    vi.mocked(getCaseAccessToken).mockReset().mockResolvedValue(null);
    vi.mocked(getEntitiesByCaseId).mockReset().mockResolvedValue([]);
  });

  describe("POST /api/cases", () => {
    it("trả về 429 khi rate limit bị vượt quá", async () => {
      vi.mocked(checkRateLimit).mockResolvedValueOnce({
        allowed: false,
        remaining: 0,
        resetAt: new Date(Date.now() + 60000),
      });

      const formData = new FormData();
      formData.append("text", "Nội dung báo cáo lừa đảo DEMO");

      const req = new NextRequest("http://localhost:3000/api/cases", {
        method: "POST",
        body: formData,
      });

      const res = await postCases(req);
      expect(res.status).toBe(429);
      const json = await res.json();
      expect(json.error.code).toBe("rate_limited");
    });

    it("trả về 400 khi không có cả text lẫn file ảnh", async () => {
      vi.mocked(checkRateLimit).mockResolvedValueOnce({
        allowed: true,
        remaining: 10,
        resetAt: new Date(Date.now() + 60000),
      });

      const formData = new FormData();
      const req = new NextRequest("http://localhost:3000/api/cases", {
        method: "POST",
        body: formData,
      });

      const res = await postCases(req);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error.code).toBe("invalid_input");
    });

    it("trả về 415 khi file ảnh có magic bytes không hợp lệ", async () => {
      vi.mocked(checkRateLimit).mockResolvedValueOnce({
        allowed: true,
        remaining: 10,
        resetAt: new Date(Date.now() + 60000),
      });

      const badBytes = new Uint8Array([0x00, 0x01, 0x02, 0x03]);
      const blob = new Blob([badBytes], { type: "image/png" });

      const formData = new FormData();
      formData.append("image", blob, "test.png");

      const req = new NextRequest("http://localhost:3000/api/cases", {
        method: "POST",
        body: formData,
      });

      const res = await postCases(req);
      expect(res.status).toBe(415);
      const json = await res.json();
      expect(json.error.code).toBe("bad_type");
    });

    it("trả về 413 khi file ảnh vượt quá dung lượng cho phép", async () => {
      vi.mocked(checkRateLimit).mockResolvedValueOnce({
        allowed: true,
        remaining: 10,
        resetAt: new Date(Date.now() + 60000),
      });

      // Tạo buffer giả > 2MB (2097153 bytes) với magic bytes PNG
      const pngHeader = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
      const hugeBuffer = new Uint8Array(2097152 + 10);
      hugeBuffer.set(pngHeader, 0);
      const blob = new Blob([hugeBuffer], { type: "image/png" });

      const formData = new FormData();
      formData.append("image", blob, "large.png");

      const req = new NextRequest("http://localhost:3000/api/cases", {
        method: "POST",
        body: formData,
      });

      const res = await postCases(req);
      expect(res.status).toBe(413);
      const json = await res.json();
      expect(json.error.code).toBe("too_large");
    });

    it("tạo ca thành công từ văn bản synthetic, trả về access_token 1 lần duy nhất và ghi audit", async () => {
      vi.mocked(checkRateLimit).mockResolvedValueOnce({
        allowed: true,
        remaining: 10,
        resetAt: new Date(Date.now() + 60000),
      });

      const mockId = "00000000-0000-4000-8000-000000000001";
      vi.mocked(insertCase).mockResolvedValueOnce(mockId);
      vi.mocked(buildReporterReview).mockResolvedValueOnce({
        summary: "Tóm tắt ca",
        status: "needs_confirmation",
        entities: [],
        needs_confirmation_fields: [],
        degraded: false,
        notices: [],
      });

      const formData = new FormData();
      formData.append("text", "Đối tượng DEMO giả danh công an yêu cầu chuyển tiền vào DEMO-ACC-001");

      const req = new NextRequest("http://localhost:3000/api/cases", {
        method: "POST",
        body: formData,
      });

      const res = await postCases(req);
      expect(res.status).toBe(201);
      const json = await res.json();

      expect(json.id).toBe(mockId);
      expect(typeof json.access_token).toBe("string");
      expect(json.access_token.length).toBeGreaterThan(16);
      expect(json.status).toBe("needs_confirmation");
      expect(json.review).toBeDefined();

      // Kiểm tra token lưu vào DB đã được băm SHA-256 (không lưu raw token)
      expect(insertCase).toHaveBeenCalledWith(
        expect.objectContaining({
          source: "reporter",
          is_synthetic: true,
          status: "processing",
          raw_text: "Đối tượng DEMO giả danh công an yêu cầu chuyển tiền vào DEMO-ACC-001",
          access_token: crypto.createHash("sha256").update(json.access_token).digest("hex"),
        })
      );

      // Kiểm tra ghi audit create_case
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({
          actor: "reporter",
          action: "create_case",
          targetType: "case",
          targetId: mockId,
          detail: { inputType: "text" },
        })
      );
    });
  });

  describe("GET /api/cases (Analyst list)", () => {
    it("trả lỗi DB bằng tiếng Việt và không lộ nội dung lỗi driver", async () => {
      vi.mocked(requireAnalyst).mockResolvedValueOnce({ role: "analyst", userId: "demo" });
      vi.mocked(getCasesList).mockRejectedValueOnce(new Error("PRIVATE-DB-CONNECTION"));
      const res = await getCases(new NextRequest("http://localhost/api/cases"));
      expect(res.status).toBe(503);
      const body = await res.text();
      expect(body).toContain("Chưa tải được hàng đợi ca");
      expect(body).not.toContain("PRIVATE-DB");
    });
    it("trả về 401 khi chưa đăng nhập analyst", async () => {
      const { createErrorResponse } = await import("@/lib/http/errors");
      vi.mocked(requireAnalyst).mockResolvedValueOnce(
        createErrorResponse("unauthorized", "Yêu cầu đăng nhập tài khoản Analyst")
      );

      const res = await getCases(new NextRequest("http://localhost/api/cases"));
      expect(res.status).toBe(401);
    });

    it("trả về danh sách ca kèm linked_count cho analyst", async () => {
      vi.mocked(requireAnalyst).mockResolvedValueOnce({ role: "analyst", userId: "demo" });
      vi.mocked(getCasesList).mockResolvedValueOnce([
        {
          id: "00000000-0000-4000-8000-000000000001",
          source: "reporter",
          is_synthetic: true,
          status: "ready",
          summary: "Ca 1",
          scenario_family: "police_impersonation",
          amount_vnd: 50000000,
          transaction_time: null,
          urgency_score: 7.5,
          owner: null,
          due_at: null,
          outcome: null,
          prompt_version: "extract.v2",
          model_name: "gemini-2.5-flash",
          created_at: new Date(),
          updated_at: new Date(),
          closed_at: null,
          linked_count: 2,
        },
      ]);
      vi.mocked(getCasesQueue).mockResolvedValueOnce({
        cases: [
          {
            id: "case-1",
            source: "reporter",
            is_synthetic: false,
            status: "ready",
            summary: "Tóm tắt",
            scenario_family: "police_impersonation",
            amount_vnd: 1000000,
            transaction_time: null,
            urgency_score: 50,
            owner: null,
            due_at: null,
            outcome: null,
            prompt_version: "extract.v2",
            model_name: "gemini-2.5-flash",
            created_at: new Date(),
            updated_at: new Date(),
            closed_at: null,
            linked_count: 2,
          },
        ],
        total: 1,
        page: 1,
        pageSize: 20,
        totalPages: 1,
      });

      const res = await getCases(new NextRequest("http://localhost/api/cases"));
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.cases).toHaveLength(1);
      expect(json.cases[0].linked_count).toBe(2);
    });
  });

  describe("GET /api/cases/[id]", () => {
    const caseId = "00000000-0000-4000-8000-000000000002";
    const rawToken = "my_secret_token_abc";
    const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");

    it("trả về 404 (not_found) khi không tìm thấy ca", async () => {
      vi.mocked(getCaseById).mockResolvedValueOnce(null);
      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}`);
      const res = await getCaseByIdRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.error.code).toBe("not_found");
    });

    it("trả về 404 khi reporter gửi sai token hoặc thiếu header", async () => {
      vi.mocked(getCaseById).mockResolvedValueOnce({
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
      vi.mocked(getSession).mockResolvedValueOnce({ role: "anonymous" });
      vi.mocked(getCaseAccessToken).mockResolvedValueOnce(hashedToken);

      // Sai token
      const reqWrong = new NextRequest(`http://localhost:3000/api/cases/${caseId}`, {
        headers: { "x-case-token": "wrong_token" },
      });
      const resWrong = await getCaseByIdRoute(reqWrong, { params: Promise.resolve({ id: caseId }) });
      expect(resWrong.status).toBe(404);
      expect((await resWrong.json()).error.code).toBe("not_found");

      // Thiếu header
      const reqMissing = new NextRequest(`http://localhost:3000/api/cases/${caseId}`);
      const resMissing = await getCaseByIdRoute(reqMissing, { params: Promise.resolve({ id: caseId }) });
      expect(resMissing.status).toBe(404);
      expect((await resMissing.json()).error.code).toBe("not_found");
    });

    it("xử lý an toàn không quăng 500 khi token gửi lên có độ dài lạ", async () => {
      vi.mocked(getCaseById).mockResolvedValueOnce({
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
      vi.mocked(getSession).mockResolvedValueOnce({ role: "anonymous" });
      vi.mocked(getCaseAccessToken).mockResolvedValueOnce(hashedToken);

      // Token cực ngắn hoặc cực dài
      const reqWeird = new NextRequest(`http://localhost:3000/api/cases/${caseId}`, {
        headers: { "x-case-token": "a".repeat(10000) },
      });
      const resWeird = await getCaseByIdRoute(reqWeird, { params: Promise.resolve({ id: caseId }) });
      expect(resWeird.status).toBe(404);
      expect((await resWeird.json()).error.code).toBe("not_found");
    });

    it("trả về review có `value` unmasked cùng bank và needs_confirmation cho reporter", async () => {
      vi.mocked(getCaseById).mockResolvedValueOnce({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "needs_confirmation",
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
      vi.mocked(getSession).mockResolvedValueOnce({ role: "anonymous" });
      vi.mocked(getCaseAccessToken).mockResolvedValueOnce(hashedToken);
      vi.mocked(buildReporterReview).mockResolvedValueOnce({
        summary: "Tóm tắt",
        status: "needs_confirmation",
        entities: [
          {
            id: "ent-1",
            type: "account",
            value: "1234567890", // unmasked value
            bank: "Vietcombank",
            needs_confirmation: true,
          },
        ],
        needs_confirmation_fields: ["account"],
        degraded: false,
        notices: ["Cần xác nhận"],
      });

      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}`, {
        headers: { "x-case-token": rawToken },
      });
      const res = await getCaseByIdRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.review).toBeDefined();
      expect(json.access_token).toBeUndefined();
      expect(json.review.entities[0].value).toBe("1234567890");
      expect(json.review.entities[0].bank).toBe("Vietcombank");
      expect(json.review.entities[0].value_masked).toBeUndefined();
    });
  });

  describe("PATCH /api/cases/[id]", () => {
    const caseId = "00000000-0000-4000-8000-000000000003";
    const entityId = "00000000-0000-4000-8000-000000000099";
    const rawToken = "valid_token_123";
    const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");

    it("reporter_confirm trả về 404 khi gửi sai hoặc thiếu token", async () => {
      vi.mocked(getCaseById).mockResolvedValueOnce({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "needs_confirmation",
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
      vi.mocked(getCaseAccessToken).mockResolvedValueOnce(hashedToken);

      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}`, {
        method: "PATCH",
        headers: {
          "x-case-token": "wrong_token",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action: "reporter_confirm",
          entities: [],
        }),
      });

      const res = await patchCaseByIdRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(404);
      expect((await res.json()).error.code).toBe("not_found");
    });

    it("reporter_confirm trả về 400 khi số tài khoản không hợp lệ", async () => {
      vi.mocked(getCaseById).mockResolvedValueOnce({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "needs_confirmation",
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
      vi.mocked(getCaseAccessToken).mockResolvedValueOnce(hashedToken);
      vi.mocked(getEntitiesByCaseId).mockResolvedValueOnce([
        {
          id: entityId,
          case_id: caseId,
          type: "account",
          value_normalized: "DEMO-ACC-1",
          value_masked: "DEMO-***-1",
          bank: null,
          needs_confirmation: true,
          confirmed_by: null,
          lookup_eligible: false,
        },
      ]);

      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}`, {
        method: "PATCH",
        headers: {
          "x-case-token": rawToken,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action: "reporter_confirm",
          entities: [
            {
              id: entityId,
              value: "123", // Quá ngắn (< 6 ký tự)
            },
          ],
        }),
      });

      const res = await patchCaseByIdRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error.code).toBe("invalid_input");
    });

    it("reporter_confirm cho phép cập nhật amount_vnd và transaction_time", async () => {
      vi.mocked(getCaseById).mockResolvedValueOnce({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "needs_confirmation",
        raw_text: "test",
        summary: "test",
        tactic_profile: null,
        scenario_family: null,
        amount_vnd: null,
        transaction_time: null,
        field_state: {},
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
      vi.mocked(getCaseAccessToken).mockResolvedValueOnce(hashedToken);
      vi.mocked(getEntitiesByCaseId).mockResolvedValueOnce([
        {
          id: entityId,
          case_id: caseId,
          type: "account",
          value_normalized: "1234567890",
          value_masked: "123***7890",
          bank: null,
          needs_confirmation: true,
          confirmed_by: null,
          lookup_eligible: false,
        },
      ]);
      vi.mocked(buildReporterReview).mockResolvedValueOnce({
        summary: "test",
        status: "ready",
        entities: [],
        needs_confirmation_fields: [],
        degraded: false,
        notices: [],
      });

      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}`, {
        method: "PATCH",
        headers: {
          "x-case-token": rawToken,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action: "reporter_confirm",
          entities: [
            {
              id: entityId,
              value: "1234567890",
            },
          ],
          amount_vnd: 25000000,
          transaction_time: "2026-11-27T10:00:00Z",
        }),
      });

      const res = await patchCaseByIdRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.status).toBe("ready");
    });

    it("reporter_confirm khi degraded: cho phép thêm entity thủ công và sang ready", async () => {
      vi.mocked(getCaseById).mockResolvedValueOnce({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "degraded",
        raw_text: "Ảnh bị mờ",
        summary: null,
        tactic_profile: null,
        scenario_family: null,
        amount_vnd: null,
        transaction_time: null,
        field_state: {},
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
      vi.mocked(getCaseAccessToken).mockResolvedValueOnce(hashedToken);
      vi.mocked(getEntitiesByCaseId).mockResolvedValueOnce([]); // Ca degraded chưa có entity
      vi.mocked(buildReporterReview).mockResolvedValueOnce({
        summary: null,
        status: "ready",
        entities: [
          {
            id: "ent-new",
            type: "phone",
            value: "0912345678",
            bank: null,
            needs_confirmation: false,
          },
        ],
        needs_confirmation_fields: [],
        degraded: false,
        notices: [],
      });

      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}`, {
        method: "PATCH",
        headers: {
          "x-case-token": rawToken,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action: "reporter_confirm",
          new_entities: [
            {
              type: "phone",
              value: "0912345678",
            },
          ],
        }),
      });

      const res = await patchCaseByIdRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.status).toBe("ready");
      expect(insertEntities).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            type: "phone",
            value_normalized: "0912345678",
            confirmed_by: "reporter",
            needs_confirmation: false,
          }),
        ])
      );
    });

    it("reporter_confirm từ chối sang ready khi không có cả entity lẫn amount_vnd", async () => {
      vi.mocked(getCaseById).mockResolvedValueOnce({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "degraded",
        raw_text: "Ảnh bị mờ",
        summary: null,
        tactic_profile: null,
        scenario_family: null,
        amount_vnd: null,
        transaction_time: null,
        field_state: {},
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
      vi.mocked(getCaseAccessToken).mockResolvedValueOnce(hashedToken);
      vi.mocked(getEntitiesByCaseId).mockResolvedValueOnce([]);

      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}`, {
        method: "PATCH",
        headers: {
          "x-case-token": rawToken,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action: "reporter_confirm",
          entities: [],
          new_entities: [],
        }),
      });

      const res = await patchCaseByIdRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error.code).toBe("invalid_input");
    });

    it("analyst_update từ chối chuyển trạng thái không hợp lệ (nhảy cóc)", async () => {
      vi.mocked(getCaseById).mockResolvedValueOnce({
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
      vi.mocked(getSession).mockResolvedValueOnce({ role: "analyst", userId: "demo" });

      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "analyst_update",
          status: "closed", // Không được chuyển thẳng từ ready sang closed
        }),
      });

      const res = await patchCaseByIdRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error.code).toBe("invalid_input");
    });

    it("analyst_update đóng ca bắt buộc phải có outcome", async () => {
      vi.mocked(getCaseById).mockResolvedValueOnce({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "in_progress",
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
      vi.mocked(getSession).mockResolvedValueOnce({ role: "analyst", userId: "demo" });

      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "analyst_update",
          status: "closed",
          // Thiếu outcome
        }),
      });

      const res = await patchCaseByIdRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error.code).toBe("invalid_input");
    });
  });

  describe("cleanupExpiredFiles", () => {
    it("dọn dẹp và trả về số lượng tệp đã xóa data", async () => {
      const count = await cleanupExpiredFiles();
      expect(count).toBe(5);
    });
  });
});
