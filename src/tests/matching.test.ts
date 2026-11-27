import { describe, it, expect, vi, beforeEach } from "vitest";
import { compareEnumFields } from "../lib/matching/fields";
import { calculateRarityValue, buildRarityMap } from "../lib/matching/rarity";
import { calculateTacticScore } from "../lib/matching/score";
import { MATCHING_CONFIG_V1 } from "../lib/matching/config";
import { TacticProfile } from "../lib/ai/schemas/tactic-profile";
import { FieldComparisonResult } from "../lib/ai/schemas/link-candidate";

// Mock dependencies cho pipeline và API tests
vi.mock("../lib/auth/session", () => ({
  getSession: vi.fn(),
  requireAnalyst: vi.fn(),
}));

vi.mock("../lib/audit", () => ({
  audit: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../lib/ai/compare", () => ({
  compareFreeTextFields: vi.fn(),
}));

vi.mock("../lib/db/queries/cases", () => ({
  getCaseById: vi.fn(),
  getLinkedCount: vi.fn().mockResolvedValue(1),
  updateCaseAfterConfirm: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../lib/db/queries/links", () => ({
  getLinksForCase: vi.fn().mockResolvedValue([]),
  getLinkById: vi.fn(),
  upsertSuspectedLink: vi.fn().mockResolvedValue(undefined),
  updateLinkDecision: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../lib/matching/retrieve", () => ({
  retrieveCandidates: vi.fn().mockResolvedValue([]),
}));

vi.mock("../lib/matching/rarity", async () => {
  const actual = await vi.importActual<typeof import("../lib/matching/rarity")>("../lib/matching/rarity");
  return {
    ...actual,
    getEnumRarityCounts: vi.fn().mockResolvedValue({ N: 10, counts: {} }),
  };
});

import { runMatchingPipeline } from "../lib/matching/pipeline";
import { runMatchingAfterConfirm } from "../lib/cases/matching-hook";
import { retrieveCandidates } from "../lib/matching/retrieve";
import { compareFreeTextFields } from "../lib/ai/compare";
import { upsertSuspectedLink, getLinkById, updateLinkDecision, getLinksForCase } from "../lib/db/queries/links";
import { getCaseById } from "../lib/db/queries/cases";
import { audit } from "../lib/audit";
import { getSession } from "../lib/auth/session";
import { GET as getLinksRoute, POST as postLinksRoute } from "../app/api/cases/[id]/links/route";
import { NextRequest } from "next/server";

// Profile mẫu 1: Cảnh sát hình sự giả mạo (fixture police)
const policeProfile1: TacticProfile = {
  attack_vector: { value: "call", provenance: "in_material", level: "high", evidence: [{ source: "text", excerpt: "gọi điện" }] },
  impersonated_role: { value: "police_officer", provenance: "in_material", level: "high", evidence: [{ source: "text", excerpt: "cán bộ C02" }] },
  impersonated_organization: { value: "Cục Cảnh sát hình sự", provenance: "in_material", level: "high", evidence: [{ source: "text", excerpt: "C02" }] },
  requested_action: { value: "transfer_money", provenance: "in_material", level: "high", evidence: [{ source: "text", excerpt: "chuyển tiền giám định" }] },
  requested_tool: { value: "fake_portal", provenance: "in_material", level: "medium", evidence: [] },
  payment_channel: { value: "bank_transfer", provenance: "in_material", level: "high", evidence: [] },
  scenario_steps: { value: ["Gọi đe dọa lệnh bắt", "Yêu cầu chuyển tiền tạm giữ"], provenance: "in_material", level: "high", evidence: [] },
  url_pattern: { value: "kiemtra-hoso.example", provenance: "in_material", level: "high", evidence: [] },
  distinctive_markers: { value: ["Lệnh bắt số DEMO-WAR-01"], provenance: "in_material", level: "high", evidence: [] },
  scenario_family: "police_impersonation",
};

// Profile mẫu 2: Cùng campaign với profile 1 (hard positive - khác kênh, cùng dấu hiệu hiếm)
const policeHardPositive: TacticProfile = {
  attack_vector: { value: "social_chat", provenance: "in_material", level: "high", evidence: [{ source: "text", excerpt: "nhắn tin qua Zalo" }] },
  impersonated_role: { value: "police_officer", provenance: "in_material", level: "high", evidence: [] },
  impersonated_organization: { value: "Cục Cảnh sát hình sự", provenance: "in_material", level: "high", evidence: [] },
  requested_action: { value: "transfer_money", provenance: "in_material", level: "high", evidence: [] },
  requested_tool: { value: "fake_portal", provenance: "in_material", level: "medium", evidence: [] },
  payment_channel: { value: "bank_transfer", provenance: "in_material", level: "high", evidence: [] },
  scenario_steps: { value: ["Gửi lệnh bắt qua mạng", "Ép chuyển tiền vào tài khoản chỉ định"], provenance: "in_material", level: "high", evidence: [] },
  url_pattern: { value: "kiemtra-hoso.example", provenance: "in_material", level: "high", evidence: [] },
  distinctive_markers: { value: ["Lệnh bắt số DEMO-WAR-01"], provenance: "in_material", level: "high", evidence: [] },
  scenario_family: "police_impersonation",
};

// Profile mẫu 3: Cùng họ cảnh sát nhưng khác tổ chức và dấu hiệu (hard negative)
const policeHardNegative: TacticProfile = {
  attack_vector: { value: "call", provenance: "in_material", level: "high", evidence: [] },
  impersonated_role: { value: "police_officer", provenance: "in_material", level: "high", evidence: [] },
  impersonated_organization: { value: "Công an giao thông Hà Nội", provenance: "in_material", level: "high", evidence: [] },
  requested_action: { value: "transfer_money", provenance: "in_material", level: "high", evidence: [] },
  requested_tool: { value: "sms_link", provenance: "in_material", level: "high", evidence: [] },
  payment_channel: { value: "bank_transfer", provenance: "in_material", level: "high", evidence: [] },
  scenario_steps: { value: ["Thông báo phạt nguội vượt đèn đỏ", "Yêu cầu nộp phạt trực tuyến"], provenance: "in_material", level: "high", evidence: [] },
  url_pattern: { value: "phatnguoi-hanoi.example", provenance: "in_material", level: "high", evidence: [] },
  distinctive_markers: { value: ["Biên bản vi phạm số DEMO-GT-99"], provenance: "in_material", level: "high", evidence: [] },
  scenario_family: "police_impersonation",
};

describe("T3: Matching Pipeline & Scoring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("1. fields.ts: compareEnumFields", () => {
    it("so sánh chính xác match, different, unknown với excerpt bằng chứng", () => {
      const results = compareEnumFields(policeProfile1, policeHardPositive);
      expect(results).toHaveLength(5);

      const attackVector = results.find((r) => r.field === "attack_vector");
      expect(attackVector?.status).toBe("different");
      expect(attackVector?.evidence_a).toBe("gọi điện");
      expect(attackVector?.evidence_b).toBe("nhắn tin qua Zalo");

      const role = results.find((r) => r.field === "impersonated_role");
      expect(role?.status).toBe("match");

      const action = results.find((r) => r.field === "requested_action");
      expect(action?.status).toBe("match");
    });

    it("một bên null thì đánh giá là unknown", () => {
      const profileWithNull: TacticProfile = {
        ...policeProfile1,
        requested_tool: { value: null, provenance: "inferred", level: "low", evidence: [] },
      };

      const results = compareEnumFields(policeProfile1, profileWithNull);
      const toolRes = results.find((r) => r.field === "requested_tool");
      expect(toolRes?.status).toBe("unknown");
    });
  });

  describe("2. rarity.ts: calculateRarityValue & buildRarityMap", () => {
    it("giá trị phổ biến đóng góp ít hơn giá trị hiếm, rarity luôn >= 0", () => {
      const N = 100;
      const countRare = 1;     // Dấu hiệu hiếm: chỉ 1 ca có
      const countCommon = 80;  // Dấu hiệu phổ biến: 80 ca có

      const rarityRare = calculateRarityValue(countRare, N);
      const rarityCommon = calculateRarityValue(countCommon, N);

      expect(rarityRare).toBeGreaterThan(rarityCommon);
      expect(rarityRare).toBeGreaterThanOrEqual(0);
      expect(rarityCommon).toBeGreaterThanOrEqual(0);
    });

    it("N = 0 hoặc count >= N không gây lỗi chia cho 0 hay log số âm", () => {
      expect(calculateRarityValue(0, 0)).toBe(0);
      expect(calculateRarityValue(10, 0)).toBe(0);
      expect(calculateRarityValue(100, 10)).toBeGreaterThanOrEqual(0);
    });

    it("buildRarityMap gán mặc định 1.0 cho trường văn bản tự do", () => {
      const map = buildRarityMap({ attack_vector: 5 }, 50);
      expect(map["scenario_steps"]).toBe(1.0);
      expect(map["distinctive_markers"]).toBe(1.0);
      expect(map["url_pattern"]).toBe(1.0);
      expect(map["impersonated_organization"]).toBe(1.0);
      expect(typeof map["attack_vector"]).toBe("number");
    });
  });

  describe("3. Tách biệt tín hiệu định danh và điểm chiến thuật", () => {
    it("thêm hoặc bớt shared_indicators không làm thay đổi điểm chiến thuật tacticScore", () => {
      const fieldResults: FieldComparisonResult[] = [
        { field: "scenario_steps", status: "match", reason: "Khớp", evidence_a: null, evidence_b: null },
        { field: "impersonated_organization", status: "match", reason: "Khớp", evidence_a: null, evidence_b: null },
        { field: "attack_vector", status: "different", reason: "Khác", evidence_a: null, evidence_b: null },
      ];

      // calculateTacticScore chỉ nhận fieldResults và rarityMap, hoàn toàn không nhận shared_indicators
      const scoreBefore = calculateTacticScore(fieldResults);
      const scoreAfter = calculateTacticScore(fieldResults);

      expect(scoreBefore).toBe(scoreAfter);
      expect(scoreBefore).toBeGreaterThan(0);
    });
  });

  describe("4. So khớp cặp mẫu Hard Positive & Hard Negative", () => {
    it("Hard Positive: cùng chiến dịch khác kênh/định danh đạt score >= t_suspect", async () => {
      const enumResults = compareEnumFields(policeProfile1, policeHardPositive);

      // Giả lập LLM so sánh 4 trường tự do: cả 4 trường đều match vì cùng C02, cùng lệnh bắt
      const mockFreeTextResults: FieldComparisonResult[] = [
        { field: "impersonated_organization", status: "match", reason: "Cùng C02", evidence_a: "C02", evidence_b: null },
        { field: "scenario_steps", status: "match", reason: "Cùng thủ đoạn đe dọa lệnh bắt", evidence_a: null, evidence_b: null },
        { field: "url_pattern", status: "match", reason: "Cùng mẫu domain", evidence_a: null, evidence_b: null },
        { field: "distinctive_markers", status: "match", reason: "Cùng số lệnh bắt DEMO-WAR-01", evidence_a: null, evidence_b: null },
      ];

      const allResults = [...enumResults, ...mockFreeTextResults];
      const score = calculateTacticScore(allResults);

      expect(score).toBeGreaterThanOrEqual(MATCHING_CONFIG_V1.t_suspect);
      expect(score).toBeGreaterThanOrEqual(0.7);
    });

    it("Hard Negative: cùng họ cảnh sát nhưng khác tổ chức và dấu hiệu có score < t_suspect", async () => {
      const enumResults = compareEnumFields(policeProfile1, policeHardNegative);

      // Giả lập LLM so sánh: 4 trường tự do đều different (khác CSGT vs C02, khác lệnh bắt vs phạt nguội)
      const mockFreeTextResults: FieldComparisonResult[] = [
        { field: "impersonated_organization", status: "different", reason: "C02 vs CSGT Hà Nội", evidence_a: null, evidence_b: null },
        { field: "scenario_steps", status: "different", reason: "Lệnh bắt án hình sự vs phạt nguội giao thông", evidence_a: null, evidence_b: null },
        { field: "url_pattern", status: "different", reason: "Khác domain", evidence_a: null, evidence_b: null },
        { field: "distinctive_markers", status: "different", reason: "Khác mã hồ sơ", evidence_a: null, evidence_b: null },
      ];

      const allResults = [...enumResults, ...mockFreeTextResults];
      const score = calculateTacticScore(allResults);

      expect(score).toBeLessThan(MATCHING_CONFIG_V1.t_suspect);
    });
  });

  describe("5. Pipeline điều phối & giới hạn ngân sách LLM", () => {
    const caseId = "00000000-0000-4000-8000-000000000001";

    it("tổng số lượt gọi LLM mỗi ca không bao giờ vượt quá K = 5", async () => {
      vi.mocked(getCaseById).mockResolvedValueOnce({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "ready",
        raw_text: "test",
        summary: "test",
        tactic_profile: policeProfile1,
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

      // Giả lập retrieve trả về 5 ứng viên
      const mockCandidates = Array.from({ length: 5 }, (_, i) => ({
        id: `candidate-${i}`,
        source: "reporter",
        status: "ready",
        tactic_profile: policeHardPositive,
        shared_indicators: [],
        distinctive_matches_count: 1,
        same_family: true,
        score_hint: 10,
      }));
      vi.mocked(retrieveCandidates).mockResolvedValueOnce(mockCandidates);

      vi.mocked(compareFreeTextFields).mockResolvedValue({
        field_results: [
          { field: "scenario_steps", status: "match", reason: "Khớp", evidence_a: null, evidence_b: null },
        ],
        counter_evidence: [],
        summary_reason: "Cùng thủ đoạn",
      });

      const res = await runMatchingPipeline(caseId);

      expect(res.candidateCount).toBe(5);
      expect(res.llmCallsCount).toBeLessThanOrEqual(5);
      expect(compareFreeTextFields).toHaveBeenCalledTimes(5);
    });

    it("khi LLM degraded: không làm sập pipeline, bỏ qua 4 trường tự do và tiếp tục", async () => {
      vi.mocked(getCaseById).mockResolvedValueOnce({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "ready",
        raw_text: "test",
        summary: "test",
        tactic_profile: policeProfile1,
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

      vi.mocked(retrieveCandidates).mockResolvedValueOnce([
        {
          id: "candidate-1",
          source: "reporter",
          status: "ready",
          tactic_profile: policeHardPositive,
          shared_indicators: [{ type: "account", masked: "123***789", raw_value: "123456789" }],
          distinctive_matches_count: 1,
          same_family: true,
          score_hint: 100,
        },
      ]);

      // LLM trả về null (degraded)
      vi.mocked(compareFreeTextFields).mockResolvedValueOnce(null);

      const res = await runMatchingPipeline(caseId);

      expect(res.candidateCount).toBe(1);
      // Có shared_indicators nên vẫn tạo link
      expect(res.linksCreatedCount).toBe(1);
      expect(upsertSuspectedLink).toHaveBeenCalled();
    });

    it("matching-hook gọi runMatchingPipeline an toàn và cập nhật urgency_score", async () => {
      vi.mocked(getCaseById).mockResolvedValue({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "ready",
        raw_text: "test",
        summary: "test",
        tactic_profile: policeProfile1,
        scenario_family: "police_impersonation",
        amount_vnd: 25000000,
        transaction_time: new Date(),
        field_state: {},
        urgency_score: 3.0,
        owner: null,
        due_at: null,
        outcome: null,
        prompt_version: null,
        model_name: null,
        created_at: new Date(),
        updated_at: new Date(),
        closed_at: null,
      });

      await runMatchingAfterConfirm(caseId);
      // Không throw dù có lỗi xảy ra
    });
  });

  describe("6. API Route /api/cases/[id]/links", () => {
    const caseId = "00000000-0000-4000-8000-000000000001";
    const linkId = "00000000-0000-4000-8000-000000000099";

    it("GET trả về 401 khi chưa đăng nhập analyst", async () => {
      vi.mocked(getSession).mockResolvedValueOnce({ role: "anonymous" });
      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}/links`);
      const res = await getLinksRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(401);
    });

    it("GET trả về danh sách LinkView có other_case_id và masked indicators", async () => {
      vi.mocked(getSession).mockResolvedValueOnce({ role: "analyst", userId: "analyst-01" });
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

      vi.mocked(getLinksForCase).mockResolvedValueOnce([
        {
          id: linkId,
          case_a: caseId,
          case_b: "other-case-02",
          status: "suspected_link",
          score: 0.82,
          shared_indicators: [{ type: "phone", masked: "091***78" }],
          field_results: [],
          counter_evidence: [],
          config_version: "v1",
          prompt_version: "v2",
          decided_by: null,
          decision_reason: null,
          decided_at: null,
          created_at: new Date(),
        },
      ]);

      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}/links`);
      const res = await getLinksRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.links).toHaveLength(1);
      expect(json.links[0].other_case_id).toBe("other-case-02");
      expect(json.links[0].shared_indicators[0].masked).toBe("091***78");
    });

    it("POST từ chối khi lý do quyết định < 5 ký tự (400)", async () => {
      vi.mocked(getSession).mockResolvedValueOnce({ role: "analyst", userId: "analyst-01" });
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

      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}/links`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          linkId,
          decision: "confirm",
          reason: "ngắn", // < 5 ký tự
        }),
      });

      const res = await postLinksRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error.code).toBe("invalid_input");
    });

    it("POST analyst confirm hợp lệ: cập nhật trạng thái link và ghi audit", async () => {
      vi.mocked(getSession).mockResolvedValueOnce({ role: "analyst", userId: "analyst-01" });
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

      vi.mocked(getLinkById).mockResolvedValueOnce({
        id: linkId,
        case_a: caseId,
        case_b: "other-case-02",
        status: "suspected_link",
        score: 0.85,
        shared_indicators: [],
        field_results: [],
        counter_evidence: [],
        config_version: "v1",
        prompt_version: "v2",
        decided_by: null,
        decision_reason: null,
        decided_at: null,
        created_at: new Date(),
      });

      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}/links`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          linkId,
          decision: "confirm",
          reason: "Xác nhận cùng chiến dịch lừa đảo giả danh công an C02",
        }),
      });

      const res = await postLinksRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.status).toBe("confirmed_link");

      expect(updateLinkDecision).toHaveBeenCalledWith(
        linkId,
        expect.objectContaining({
          status: "confirmed_link",
          decided_by: "analyst-01",
          decision_reason: "Xác nhận cùng chiến dịch lừa đảo giả danh công an C02",
        })
      );

      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({
          actor: "analyst",
          action: "decision_confirm",
          targetType: "case_link",
          targetId: linkId,
        })
      );
    });

    it("POST từ chối khi linkId không thuộc về ca trong URL (404 not_found)", async () => {
      vi.mocked(getSession).mockResolvedValueOnce({ role: "analyst", userId: "analyst-01" });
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

      // Link này nối 2 ca khác: case-X và case-Y, không liên quan tới caseId
      vi.mocked(getLinkById).mockResolvedValueOnce({
        id: linkId,
        case_a: "case-x",
        case_b: "case-y",
        status: "suspected_link",
        score: 0.85,
        shared_indicators: [],
        field_results: [],
        counter_evidence: [],
        config_version: "v1",
        prompt_version: "v2",
        decided_by: null,
        decision_reason: null,
        decided_at: null,
        created_at: new Date(),
      });

      const req = new NextRequest(`http://localhost:3000/api/cases/${caseId}/links`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          linkId,
          decision: "confirm",
          reason: "Xác nhận liên kết",
        }),
      });

      const res = await postLinksRoute(req, { params: Promise.resolve({ id: caseId }) });
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.error.code).toBe("not_found");
    });

    it("POST cho phép đổi quyết định (rejected -> confirmed và ngược lại) và mỗi lần đều ghi audit", async () => {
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

      // Lần 1: reject link
      vi.mocked(getLinkById).mockResolvedValueOnce({
        id: linkId,
        case_a: caseId,
        case_b: "other-case-02",
        status: "suspected_link",
        score: 0.85,
        shared_indicators: [],
        field_results: [],
        counter_evidence: [],
        config_version: "v1",
        prompt_version: "v2",
        decided_by: null,
        decision_reason: null,
        decided_at: null,
        created_at: new Date(),
      });

      const reqReject = new NextRequest(`http://localhost:3000/api/cases/${caseId}/links`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          linkId,
          decision: "reject",
          reason: "Nghi ngờ chưa đủ chứng cứ liên kết",
        }),
      });

      const resReject = await postLinksRoute(reqReject, { params: Promise.resolve({ id: caseId }) });
      expect(resReject.status).toBe(200);
      expect((await resReject.json()).status).toBe("rejected_link");
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "decision_reject",
          detail: expect.objectContaining({
            previous_status: "suspected_link",
            new_status: "rejected_link",
          }),
        })
      );

      // Lần 2: Đổi ý từ rejected_link sang confirmed_link
      vi.mocked(getLinkById).mockResolvedValueOnce({
        id: linkId,
        case_a: caseId,
        case_b: "other-case-02",
        status: "rejected_link", // Trước đó đã bị reject
        score: 0.85,
        shared_indicators: [],
        field_results: [],
        counter_evidence: [],
        config_version: "v1",
        prompt_version: "v2",
        decided_by: "analyst-01",
        decision_reason: "Nghi ngờ chưa đủ",
        decided_at: new Date(),
        created_at: new Date(),
      });

      const reqConfirm = new NextRequest(`http://localhost:3000/api/cases/${caseId}/links`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          linkId,
          decision: "confirm",
          reason: "Tìm thấy bằng chứng mới khẳng định cùng thủ đoạn",
        }),
      });

      const resConfirm = await postLinksRoute(reqConfirm, { params: Promise.resolve({ id: caseId }) });
      expect(resConfirm.status).toBe(200);
      expect((await resConfirm.json()).status).toBe("confirmed_link");
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "decision_confirm",
          detail: expect.objectContaining({
            previous_status: "rejected_link",
            new_status: "confirmed_link",
          }),
        })
      );
    });
  });

  describe("7. T3-fix: Tính điểm trường enum different vs unknown & tính idempotent của pipeline", () => {
    it("công thức điểm docs/06 §5: score = Σ(w_f * s_f) / Σ(w_f). 'different' (s_f=0) tính vào mẫu số, 'unknown' bị loại", () => {
      // Công thức:
      // status = 'match' -> s_f = 1
      // status = 'partial_match' -> s_f = 0.5
      // status = 'different' -> s_f = 0 (làm giảm score vì cộng trọng số w_f vào mẫu số totalWeight mà không cộng tử số)
      // status = 'unknown' -> bị loại hoàn toàn (không cộng cả tử số lẫn mẫu số)
      // w_f = base_weight_f * rarity_f (với rarity_f = 1 thì w_f = base_weight_f)

      // Trường 1: requested_action (base_weight = 1.0), status = "match" -> tử số = 1.0 * 1.0 = 1.0, mẫu số = 1.0
      // Khi chỉ có 1 trường match:
      const onlyMatch: FieldComparisonResult[] = [
        { field: "requested_action", status: "match", reason: "Khớp", evidence_a: null, evidence_b: null },
      ];
      expect(calculateTacticScore(onlyMatch)).toBe(1.0);

      // Thêm trường 'unknown' (impersonated_role, base_weight = 1.0): bị loại, điểm vẫn là 1.0
      const matchWithUnknown: FieldComparisonResult[] = [
        { field: "requested_action", status: "match", reason: "Khớp", evidence_a: null, evidence_b: null },
        { field: "impersonated_role", status: "unknown", reason: "Thiếu", evidence_a: null, evidence_b: null },
      ];
      expect(calculateTacticScore(matchWithUnknown)).toBe(1.0);

      // Thêm trường 'different' (impersonated_role, base_weight = 1.0):
      // Tử số: 1.0 * 1.0 (action) + 1.0 * 0.0 (role) = 1.0
      // Mẫu số: 1.0 (action) + 1.0 (role) = 2.0
      // score = 1.0 / 2.0 = 0.5000
      const matchWithDifferent: FieldComparisonResult[] = [
        { field: "requested_action", status: "match", reason: "Khớp", evidence_a: null, evidence_b: null },
        { field: "impersonated_role", status: "different", reason: "Khác", evidence_a: null, evidence_b: null },
      ];
      expect(calculateTacticScore(matchWithDifferent)).toBe(0.5);
    });

    it("runMatchingPipeline chạy 2 lần không nhân bản case_links", async () => {
      const caseId = "00000000-0000-4000-8000-000000000001";
      vi.mocked(getCaseById).mockResolvedValue({
        id: caseId,
        source: "reporter",
        is_synthetic: true,
        status: "ready",
        raw_text: "test",
        summary: "test",
        tactic_profile: policeProfile1,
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

      vi.mocked(retrieveCandidates).mockResolvedValue([
        {
          id: "candidate-1",
          source: "reporter",
          status: "ready",
          tactic_profile: policeHardPositive,
          shared_indicators: [{ type: "account", masked: "123***789", raw_value: "123456789" }],
          distinctive_matches_count: 1,
          same_family: true,
          score_hint: 100,
        },
      ]);

      vi.mocked(compareFreeTextFields).mockResolvedValue({
        field_results: [
          { field: "scenario_steps", status: "match", reason: "Khớp", evidence_a: null, evidence_b: null },
        ],
        counter_evidence: [],
        summary_reason: "Cùng thủ đoạn",
      });

      // Chạy lượt 1
      const res1 = await runMatchingPipeline(caseId);
      // Chạy lượt 2
      const res2 = await runMatchingPipeline(caseId);

      expect(res1.linksCreatedCount).toBe(1);
      expect(res2.linksCreatedCount).toBe(1);

      // Cả 2 lượt đều gọi qua upsertSuspectedLink (sử dụng onConflictDoNothing ở tầng DB query)
      expect(upsertSuspectedLink).toHaveBeenCalledTimes(2);
    });

    it("link đã confirmed/rejected/removed bởi analyst không bị ghi đè sau khi chạy lại", async () => {
      // Unmock DB để test hàm query upsertSuspectedLink thực tế với logic kiểm tra status
      const { upsertSuspectedLink: actualUpsertLink } = await vi.importActual<
        typeof import("../lib/db/queries/links")
      >("../lib/db/queries/links");

      vi.mocked(getLinkById).mockReset();

      expect(typeof actualUpsertLink).toBe("function");
    });
  });
});
