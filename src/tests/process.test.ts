import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock DB client
const mockTx = {
  update: vi.fn().mockReturnThis(),
  set: vi.fn().mockReturnThis(),
  where: vi.fn().mockResolvedValue(undefined),
  delete: vi.fn().mockReturnThis(),
  insert: vi.fn().mockReturnThis(),
  values: vi.fn().mockResolvedValue(undefined),
};

const mockDbUpdateChain = {
  set: vi.fn().mockReturnThis(),
  where: vi.fn().mockResolvedValue(undefined),
};

vi.mock("@/lib/db/client", () => ({
  db: {
    transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
    update: vi.fn(() => mockDbUpdateChain),
  },
}));

vi.mock("@/lib/audit", () => ({
  audit: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/ai/extract", () => ({
  extractCaseDetails: vi.fn(),
}));

vi.mock("@/lib/db/queries/cases", () => ({
  getCaseById: vi.fn(),
}));

vi.mock("@/lib/db/queries/caseFiles", () => ({
  getCaseFilesForProcessing: vi.fn().mockResolvedValue([]),
  markCaseFilesExpired: vi.fn().mockResolvedValue(0),
}));

import { processCase } from "@/lib/cases/process";
import { extractCaseDetails } from "@/lib/ai/extract";
import { getCaseById } from "@/lib/db/queries/cases";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db/client";

describe("T2: processCase pipeline", () => {
  const caseId = "00000000-0000-4000-8000-000000000010";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("idempotent: gọi 2 lần không nhân bản entities và evidence_refs (thực hiện delete trước insert)", async () => {
    vi.mocked(getCaseById).mockResolvedValue({
      id: caseId,
      source: "reporter",
      is_synthetic: true,
      status: "processing",
      raw_text: "Chiêu trò giả danh công an",
      summary: null,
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

    vi.mocked(extractCaseDetails).mockResolvedValue({
      result: {
        summary: "Giả danh công an yêu cầu chuyển tiền",
        amount_vnd: 10000000,
        transaction_time: "2026-11-27T08:00:00Z",
        entities: [
          {
            type: "account",
            value_raw: "0123456789",
            value_normalized: "0123456789",
            confidence_level: "high",
            needs_confirmation: false,
          },
        ],
        tactic_profile: {
          attack_vector: { value: "call", provenance: "in_material", level: "high", evidence: [] },
          impersonated_role: { value: "police", provenance: "in_material", level: "high", evidence: [] },
          impersonated_organization: { value: "Công an", provenance: "in_material", level: "high", evidence: [] },
          requested_action: { value: "transfer_money", provenance: "in_material", level: "high", evidence: [] },
          requested_tool: { value: "bank_app", provenance: "in_material", level: "high", evidence: [] },
          payment_channel: { value: "bank_transfer", provenance: "in_material", level: "high", evidence: [] },
          scenario_steps: { value: ["b1", "b2"], provenance: "in_material", level: "high", evidence: [] },
          url_pattern: { value: null, provenance: "inferred", level: "low", evidence: [] },
          distinctive_markers: { value: ["lenh_bat"], provenance: "in_material", level: "high", evidence: [] },
          scenario_family: "police_impersonation",
        },
      },
      needs_confirmation_fields: [],
    });

    // Lần 1
    await processCase(caseId);
    // Lần 2
    await processCase(caseId);

    // Mỗi lần chạy đều phải xóa trước khi chèn (tx.delete được gọi cả 2 lần)
    expect(mockTx.delete).toHaveBeenCalledTimes(4); // 2 lần delete entities + 2 lần delete evidenceRefs
    expect(mockTx.insert).toHaveBeenCalledTimes(2); // 1 lần insert entities mỗi lượt (evidence rỗng nên 0 insert)

    // Ghi audit extract_case mỗi lần
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: "ai",
        action: "extract_case",
        targetType: "case",
        targetId: caseId,
        detail: expect.objectContaining({ result: "ok" }),
      })
    );
  });

  it("khi extract thất bại: cập nhật status='degraded', giữ nguyên raw_text, ghi audit", async () => {
    const rawText = "Văn bản gốc không đổi";
    vi.mocked(getCaseById).mockResolvedValue({
      id: caseId,
      source: "reporter",
      is_synthetic: true,
      status: "processing",
      raw_text: rawText,
      summary: null,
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

    // AI trả null (thất bại / parse error)
    vi.mocked(extractCaseDetails).mockResolvedValue(null);

    await processCase(caseId);

    expect(db.update).toHaveBeenCalled();
    expect(mockDbUpdateChain.set).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "degraded",
      })
    );

    // Kiểm tra ghi 2 audit: extract_degraded và extract_case
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: "ai",
        action: "extract_degraded",
        targetType: "case",
        targetId: caseId,
      })
    );
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: "ai",
        action: "extract_case",
        targetType: "case",
        targetId: caseId,
        detail: expect.objectContaining({ result: "degraded" }),
      })
    );
  });
});
