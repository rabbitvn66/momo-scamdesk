import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(), readCase: vi.fn(), readToken: vi.fn(), readEntities: vi.fn(),
  confirmCase: vi.fn(), updateCase: vi.fn(), confirmEntity: vi.fn(), insertEntities: vi.fn(),
  audit: vi.fn(), matching: vi.fn(), revoke: vi.fn(), review: vi.fn(), reporterTransaction: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/db/queries/analystConfirmation", () => ({ confirmCaseAsReporter: mocks.reporterTransaction, confirmCaseAsAnalyst: vi.fn() }));
vi.mock("@/lib/db/queries/cases", () => ({
  getCaseById: mocks.readCase, getCaseAccessToken: mocks.readToken,
  updateCaseAfterConfirm: mocks.confirmCase, updateCaseAnalyst: mocks.updateCase,
  getLinkedCount: vi.fn(),
  CaseUpdateConflict: class extends Error {},
}));
vi.mock("@/lib/db/queries/entities", () => ({
  getEntitiesByCaseId: mocks.readEntities, updateEntityConfirmed: mocks.confirmEntity,
  insertEntities: mocks.insertEntities,
}));
vi.mock("@/lib/db/queries/evidence", () => ({ getEvidenceByCaseId: vi.fn() }));
vi.mock("@/lib/db/queries/indicators", () => ({ revokeAllCaseIndicators: mocks.revoke }));
vi.mock("@/lib/cases/review", () => ({ buildReporterReview: mocks.review }));
vi.mock("@/lib/cases/matching-hook", () => ({ runMatchingAfterConfirm: mocks.matching }));
vi.mock("@/lib/precheck/referral", () => ({ isPrecheckReferral: vi.fn().mockResolvedValue(false) }));
vi.mock("@/lib/audit", () => ({ audit: mocks.audit, auditStrict: async (...args: unknown[]) => { await mocks.audit(...args); return true; } }));

import { PATCH } from "@/app/api/cases/[id]/route";

const caseId = "00000000-0000-4000-8000-000000000003";
const entityId = "00000000-0000-4000-8000-000000000099";
const token = "test-reporter-capability";
const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
const context = { params: Promise.resolve({ id: caseId }) };
const url = `http://localhost/api/cases/${caseId}`;

function request(body: unknown, reporterToken?: string) {
  return new NextRequest(url, {
    method: "PATCH",
    headers: { "content-type": "application/json", ...(reporterToken ? { "x-case-token": reporterToken } : {}) },
    body: JSON.stringify(body),
  });
}
function expectNoMutation() {
  for (const mutation of [mocks.reporterTransaction, mocks.confirmCase, mocks.updateCase, mocks.confirmEntity,
    mocks.insertEntities, mocks.audit, mocks.matching, mocks.revoke]) {
    expect(mutation).not.toHaveBeenCalled();
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue({ role: "anonymous" });
  mocks.readToken.mockResolvedValue(tokenHash);
  mocks.readCase.mockResolvedValue(null);
  mocks.readEntities.mockResolvedValue([]);
  mocks.review.mockResolvedValue({ status: "ready", entities: [], notices: [] });
  mocks.reporterTransaction.mockResolvedValue("ready");
});
afterEach(() => vi.restoreAllMocks());

describe("case PATCH resource boundaries precede schema traversal and mutations", () => {
  it("rejects oversized Content-Length before obtaining a body reader", async () => {
    const req = new NextRequest(url, {
      method: "PATCH", headers: { "content-length": "65537" }, body: "{}",
    });
    const reader = vi.spyOn(req.body!, "getReader");
    const response = await PATCH(req, context);
    expect(response.status).toBe(413);
    expect(reader).not.toHaveBeenCalled();
    expect(mocks.session).not.toHaveBeenCalled();
    expect(mocks.readToken).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it.each([undefined, "1"])("caps streamed bytes with Content-Length %s and cancels unread data", async (length) => {
    let pulled = 0;
    const cancel = vi.fn();
    const chunks = [new Uint8Array(32768), new Uint8Array(32768), new Uint8Array(1)];
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        const chunk = chunks[pulled++];
        if (chunk) controller.enqueue(chunk);
        else throw new Error("The handler must cancel after the byte limit");
      },
      cancel,
    }, { highWaterMark: 0 });
    const req = new NextRequest(url, {
      method: "PATCH", headers: length ? { "content-length": length } : {}, body: stream,
    });
    const arrays = vi.spyOn(z.ZodArray.prototype, "_parse");
    const response = await PATCH(req, context);
    expect(response.status).toBe(413);
    expect(cancel).toHaveBeenCalledOnce();
    expect(pulled).toBe(3);
    expect(arrays).not.toHaveBeenCalled();
    expect(mocks.readCase).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it("measures UTF-8 bytes rather than JavaScript string length", async () => {
    const response = await PATCH(request({ action: "analyst_update", owner: "đ".repeat(33000) }), context);
    expect(response.status).toBe(413);
    expect(mocks.session).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it("returns a controlled error for malformed JSON", async () => {
    const response = await PATCH(new NextRequest(url, { method: "PATCH", body: '{"action":' }), context);
    expect(response.status).toBe(400);
    expect(mocks.readCase).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it.each(["anonymous", "user", "admin"])("rejects malformed analyst input from %s before Zod", async (role) => {
    mocks.session.mockResolvedValue({ role });
    const arrays = vi.spyOn(z.ZodArray.prototype, "_parse");
    const objects = vi.spyOn(z.ZodObject.prototype, "_parse");
    const response = await PATCH(request({ action: "analyst_update", status: {}, entities: Array(10000).fill(null) }), context);
    expect(response.status).toBe(401);
    expect(arrays).not.toHaveBeenCalled();
    expect(objects).not.toHaveBeenCalled();
    expect(mocks.readCase).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it.each([undefined, "wrong-token"])("rejects malformed reporter input with token %s before Zod", async (providedToken) => {
    const arrays = vi.spyOn(z.ZodArray.prototype, "_parse");
    const response = await PATCH(request({ action: "reporter_confirm", entities: Array(10000).fill(null) }, providedToken), context);
    expect(response.status).toBe(404);
    expect(arrays).not.toHaveBeenCalled();
    expect(mocks.readCase).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it.each(["entities", "new_entities"])("caps %s before Zod can enumerate invalid entries", async (field) => {
    const arrays = vi.spyOn(z.ZodArray.prototype, "_parse");
    const response = await PATCH(request({ action: "reporter_confirm", [field]: Array(10000).fill(null) }, token), context);
    expect(response.status).toBe(400);
    expect((await response.json()).error.message).toContain("20 định danh");
    expect(arrays).not.toHaveBeenCalled();
    expect(mocks.readCase).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it.each([
    { entities: [{ id: entityId, value: "a".repeat(2049) }] },
    { new_entities: [{ type: "account", value: "a".repeat(2049) }] },
    { new_entities: [{ type: "account", value: "DEMO-ACC-1", bank: "a".repeat(101) }] },
    { amount_vnd: -1 }, { amount_vnd: 1.5 }, { amount_vnd: 10_000_000_001 },
    { transaction_time: "invalid" }, { transaction_time: "2026-02-30T10:00" },
    { transaction_time: "2026-12-02" },
    { transaction_time: "2026-12-02T10:00:00+99:99" },
  ])("rejects invalid reporter fields before reading/mutating the case: %j", async (fields) => {
    const response = await PATCH(request({ action: "reporter_confirm", ...fields }, token), context);
    expect(response.status).toBe(400);
    expect(mocks.readCase).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it.each([
    { owner: "a".repeat(101) }, { reason: "a".repeat(501) },
    { due_at: "invalid" }, { due_at: "2026-02-30T10:00" },
    { due_at: "2026-02-30" }, { due_at: "2026-13-02" }, { due_at: "2026-02-29" },
  ])("rejects invalid analyst fields before reading/mutating the case: %j", async (fields) => {
    mocks.session.mockResolvedValue({ role: "analyst" });
    const response = await PATCH(request({ action: "analyst_update", ...fields }), context);
    expect(response.status).toBe(400);
    expect(mocks.readCase).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it("preserves reporter confirmation with a local datetime and constant-time capability comparison", async () => {
    const timingSafeEqual = vi.spyOn(crypto, "timingSafeEqual");
    mocks.readCase.mockResolvedValue({ id: caseId, status: "degraded", amount_vnd: null, transaction_time: null, field_state: {} });
    const response = await PATCH(request({
      action: "reporter_confirm", new_entities: [{ type: "phone", value: "DEMO-PHONE-0001" }],
      amount_vnd: 2_350_000, transaction_time: "2026-12-02T10:15",
    }, token), context);
    expect(response.status).toBe(200);
    expect(timingSafeEqual).toHaveBeenCalledWith(expect.any(Buffer), expect.any(Buffer));
    expect(timingSafeEqual.mock.calls[0].map((value) => value.byteLength)).toEqual([32, 32]);
    expect(mocks.reporterTransaction).toHaveBeenCalledWith(caseId, expect.objectContaining({
      amount_vnd: 2_350_000, transaction_time: "2026-12-02T10:15", new_entities:[{type:"phone",value:"DEMO-PHONE-0001"}],
    }), tokenHash);
    expect(mocks.insertEntities).not.toHaveBeenCalled();
  });

  it("preserves analyst updates with ISO time and bounded owner", async () => {
    mocks.session.mockResolvedValue({ role: "analyst" });
    mocks.readCase.mockResolvedValue({ id: caseId, status: "in_progress", outcome: null });
    const response = await PATCH(request({
      action: "analyst_update", owner: "Chuyên viên", due_at: "2026-12-03T10:00:00+07:00",
    }), context);
    expect(response.status).toBe(200);
    expect(mocks.updateCase).toHaveBeenCalledWith(caseId, expect.objectContaining({
      owner: "Chuyên viên", due_at: new Date("2026-12-03T10:00:00+07:00"),
    }), expect.objectContaining({ status: "in_progress", outcome: null }));
  });

  it.each(["2026-12-03", "2028-02-29"])("accepts a valid date-only due_at from the analyst date input: %s", async (date) => {
    mocks.session.mockResolvedValue({ role: "analyst" });
    mocks.readCase.mockResolvedValue({ id: caseId, status: "in_progress", outcome: null });
    const response = await PATCH(request({ action: "analyst_update", due_at: date }), context);
    expect(response.status).toBe(200);
    expect(mocks.updateCase).toHaveBeenCalledWith(caseId, expect.objectContaining({ due_at: new Date(date) }), expect.objectContaining({ status: "in_progress", outcome: null }));
  });
});
