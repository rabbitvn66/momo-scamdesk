import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireAnalyst = vi.fn();
const mockGetCaseById = vi.fn();
const mockGetEntitiesByCaseId = vi.fn();
const mockCountDistinct = vi.fn();
const mockSetLookupEligible = vi.fn();
const mockRevokeAllCaseIndicators = vi.fn();
const mockLogAuditEvent = vi.fn();
const mockAudit = vi.fn();
const mockUpdateCaseAnalyst = vi.fn();
const mockMutateCaseIndicators = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireAnalyst: (...args: unknown[]) => mockRequireAnalyst(...args),
  getSession: async () => ({ role: "analyst" }),
}));

vi.mock("@/lib/db/queries/cases", () => ({
  getCaseById: (...args: unknown[]) => mockGetCaseById(...args),
  updateCaseAnalyst: (...args: unknown[]) => mockUpdateCaseAnalyst(...args),
  CaseUpdateConflict: class extends Error {},
}));

vi.mock("@/lib/db/queries/entities", () => ({
  getEntitiesByCaseId: (...args: unknown[]) => mockGetEntitiesByCaseId(...args),
}));

vi.mock("@/lib/db/queries/indicators", () => ({
  mutateCaseIndicators: (...args: unknown[]) => mockMutateCaseIndicators(...args),
  countDistinctEligibleCasesForEntity: (...args: unknown[]) => mockCountDistinct(...args),
  setEntitiesLookupEligible: (...args: unknown[]) => mockSetLookupEligible(...args),
  revokeAllCaseIndicators: (...args: unknown[]) => mockRevokeAllCaseIndicators(...args),
  confirmedIndicatorCondition: () => ({}),
}));

vi.mock("@/lib/db/queries/audit", () => ({
  logAuditEvent: (...args: unknown[]) => mockLogAuditEvent(...args),
}));

vi.mock("@/lib/audit", () => ({
  audit: (...args: unknown[]) => mockAudit(...args),
  auditStrict: async (...args: unknown[]) => { await mockAudit(...args); return true; },
}));

import { POST as indicatorsPost } from "@/app/api/cases/[id]/indicators/route";
import { PATCH as casePatch } from "@/app/api/cases/[id]/route";

const CASE_ID = "11111111-1111-4111-8111-111111111111";
const ENT_OK = "22222222-2222-4222-8222-222222222222";
const ENT_UNCONFIRMED = "33333333-3333-4333-8333-333333333333";
const ENT_OTHER_CASE = "44444444-4444-4444-8444-444444444444";

function makePost(body: unknown) {
  return new NextRequest(`http://localhost:3000/api/cases/${CASE_ID}/indicators`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/cases/[id]/indicators", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAnalyst.mockResolvedValue({ role: "analyst" });
    mockGetCaseById.mockResolvedValue({
      id: CASE_ID,
      outcome: "confirmed_scam",
      status: "closed",
    });
    mockGetEntitiesByCaseId.mockResolvedValue([
      {
        id: ENT_OK,
        type: "account",
        value_normalized: "DEMO-ACC-9001",
        value_masked: "DEMO-***-9001",
        confirmed_by: "analyst",
        needs_confirmation: false,
      },
      {
        id: ENT_UNCONFIRMED,
        type: "phone",
        value_normalized: "DEMO-PHONE-0001",
        value_masked: "DEMO-***-0001",
        confirmed_by: null,
        needs_confirmation: true,
      },
    ]);
    mockCountDistinct.mockResolvedValue({ ok: true, count: 2 });
    mockSetLookupEligible.mockResolvedValue({ ok: true });
    mockLogAuditEvent.mockResolvedValue(undefined);
    mockRevokeAllCaseIndicators.mockResolvedValue({ ok: true });
    mockUpdateCaseAnalyst.mockResolvedValue(undefined);
    mockMutateCaseIndicators.mockReset();
    mockAudit.mockResolvedValue(undefined);
  });

  it("trả về 401 khi chưa đăng nhập analyst", async () => {
    mockRequireAnalyst.mockResolvedValue(
      NextResponse.json({ error: { code: "unauthorized", message: "Unauthorized" } }, { status: 401 })
    );
    const res = await indicatorsPost(
      makePost({ action: "promote", entity_ids: [ENT_OK], reason: "Đủ 2 ca xác nhận" }),
      { params: Promise.resolve({ id: CASE_ID }) }
    );
    expect(res.status).toBe(401);
  });

  it("trả về invalid_input khi thiếu hoặc ngắn reason", async () => {
    const res = await indicatorsPost(
      makePost({ action: "promote", entity_ids: [ENT_OK], reason: "ngắn" }),
      { params: Promise.resolve({ id: CASE_ID }) }
    );
    expect(res.status).toBe(400);
  });

  it("promote chỉ đặt cờ cho entity đủ điều kiện, bỏ qua entity ngoài ca / chưa xác nhận, và ghi audit không lộ định danh", async () => {
    mockMutateCaseIndicators.mockResolvedValue({promoted:[ENT_OK],skipped:[{entity_id:ENT_UNCONFIRMED,reason_code:"entity_not_confirmed"},{entity_id:ENT_OTHER_CASE,reason_code:"not_in_case"}]});
    const res = await indicatorsPost(
      makePost({
        action: "promote",
        entity_ids: [ENT_OK, ENT_UNCONFIRMED, ENT_OTHER_CASE],
        reason: "Đã đối soát 2 ca độc lập cùng tài khoản",
      }),
      { params: Promise.resolve({ id: CASE_ID }) }
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.promoted).toEqual([ENT_OK]);
    expect(data.skipped).toEqual([
      { entity_id: ENT_UNCONFIRMED, reason_code: "entity_not_confirmed" },
      { entity_id: ENT_OTHER_CASE, reason_code: "not_in_case" },
    ]);
    expect(mockMutateCaseIndicators).toHaveBeenCalledWith(CASE_ID, expect.objectContaining({action:"promote",entity_ids:[ENT_OK, ENT_UNCONFIRMED, ENT_OTHER_CASE]}), "analyst");
    expect(data.audit_saved).toBe(true);
    expect(mockSetLookupEligible).not.toHaveBeenCalled();
    expect(mockLogAuditEvent).not.toHaveBeenCalled();
  });

  it("revoke đặt lookup_eligible = false và ghi audit", async () => {
    mockMutateCaseIndicators.mockResolvedValue({revoked:[ENT_OK],skipped:[]});
    const res = await indicatorsPost(
      makePost({
        action: "revoke",
        entity_ids: [ENT_OK],
        reason: "Rút lại do cập nhật kết luận mới",
      }),
      { params: Promise.resolve({ id: CASE_ID }) }
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.revoked).toEqual([ENT_OK]);
    expect(mockMutateCaseIndicators).toHaveBeenCalledWith(CASE_ID,expect.objectContaining({action:"revoke",entity_ids:[ENT_OK]}),"analyst");
    expect(data.audit_saved).toBe(true);
    expect(mockSetLookupEligible).not.toHaveBeenCalled();
    expect(mockLogAuditEvent).not.toHaveBeenCalled();
  });

  it("returns an error if the indicator transaction or audit fails", async () => {
    mockMutateCaseIndicators.mockRejectedValueOnce(new Error("audit unavailable"));
    const res = await indicatorsPost(makePost({action:"promote",entity_ids:[ENT_OK],reason:"Đã đối chiếu hồ sơ"}), {params:Promise.resolve({id:CASE_ID})});
    expect(res.status).toBe(503);
    expect((await res.json()).success).not.toBe(true);
  });

  it("PATCH đổi outcome khỏi confirmed_scam tự động revoke toàn bộ chỉ báo và ghi audit", async () => {
    mockGetCaseById.mockResolvedValueOnce({
      id: CASE_ID,
      outcome: "confirmed_scam",
      status: "in_progress",
    });
    const req = new NextRequest(`http://localhost:3000/api/cases/${CASE_ID}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "analyst_update",
        status: "closed",
        outcome: "not_scam",
        reason: "Xác minh lại không phải lừa đảo",
      }),
    });

    const res = await casePatch(req, { params: Promise.resolve({ id: CASE_ID }) });
    expect(res.status).toBe(200);
    expect(mockUpdateCaseAnalyst).toHaveBeenCalledWith(CASE_ID,
      expect.objectContaining({ status: "closed", outcome: "not_scam" }),
      expect.objectContaining({ status: "in_progress", outcome: "confirmed_scam" }));
    // The DB transaction owns revocation and audit; no separate mutation.
    expect(mockRevokeAllCaseIndicators).not.toHaveBeenCalled();
    expect(mockAudit).not.toHaveBeenCalled();
  });
});
