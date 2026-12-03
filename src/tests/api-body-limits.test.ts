import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * @file api-body-limits.test.ts
 * @description Regression TASK 039C: request quá lớn bị từ chối 413 trước khi gọi AI,
 * truy vấn DB, kiểm tra throttle hay ghi dữ liệu. Payload hợp lệ không bị chặn nhầm.
 */

const PAYLOAD_MARKER = "SECRET-MARKER-ABC123";

const mocks = vi.hoisted(() => ({
  explainPrecheck: vi.fn(),
  lookupConfirmedRecipient: vi.fn(),
  lookupConfirmedDomain: vi.fn(),
  hasEligibleIndicator: vi.fn(),
  checkLoginThrottle: vi.fn(),
  setSession: vi.fn(),
  createReferral: vi.fn(),
  checkRateLimit: vi.fn(),
}));

vi.mock("@/lib/ratelimit", () => ({
  checkRateLimit: (...args: unknown[]) => mocks.checkRateLimit(...args),
  hashIp: () => "ip-hash",
}));
vi.mock("@/lib/precheck/explain", () => ({ explainPrecheck: (...args: unknown[]) => mocks.explainPrecheck(...args) }));
vi.mock("@/lib/db/queries/precheck", () => ({
  lookupConfirmedRecipient: (...args: unknown[]) => mocks.lookupConfirmedRecipient(...args),
  lookupConfirmedDomain: (...args: unknown[]) => mocks.lookupConfirmedDomain(...args),
}));
vi.mock("@/lib/db/queries/entities", () => ({
  hasEligibleIndicator: (...args: unknown[]) => mocks.hasEligibleIndicator(...args),
}));
vi.mock("@/lib/http/security-events", () => ({ emitIndicatorProbe: vi.fn(), emitSecurityEvent: vi.fn() }));
vi.mock("@/lib/security/events", () => ({
  recordSecurityEvent: vi.fn(),
  computeTargetHash: () => "target-hash",
}));
vi.mock("@/lib/precheck/assessment", () => ({
  issueAssessment: () => "signed-assessment",
  verifyAssessment: () => ({ level: "high", score: 75, signals: [], config_version: "v", illustrative: true, intel_available: true, friction: [] }),
  AssessmentError: class AssessmentError extends Error {},
}));
vi.mock("@/lib/precheck/referral", () => ({
  createReferral: (...args: unknown[]) => mocks.createReferral(...args),
  ReferralConflict: class ReferralConflict extends Error {},
  ReferralInvalidInput: class ReferralInvalidInput extends Error {},
  ReferralLowRisk: class ReferralLowRisk extends Error {},
}));
vi.mock("@/lib/config/env", () => ({
  getSessionSecret: () => "local-unit-test-session-secret-at-least-32-characters",
  getAuthEnv: () => ({
    SESSION_SECRET: "local-unit-test-session-secret-at-least-32-characters",
    USER_DEMO_EMAIL: "u@demo.example", USER_DEMO_PASSWORD: "pw-user-1234",
    ANALYST_DEMO_EMAIL: "a@demo.example", ANALYST_DEMO_PASSWORD: "pw-analyst-1234",
    ADMIN_DEMO_EMAIL: "ad@demo.example", ADMIN_DEMO_PASSWORD: "pw-admin-1234",
  }),
}));
vi.mock("@/lib/auth/login-throttle", () => ({
  checkLoginThrottle: (...args: unknown[]) => mocks.checkLoginThrottle(...args),
  recordLoginFailure: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ setSession: (...args: unknown[]) => mocks.setSession(...args) }));
vi.mock("@/lib/audit", () => ({ audit: vi.fn() }));
vi.mock("@/lib/security/rules", () => ({ evaluateSecurityRules: vi.fn(async () => {}) }));

import { POST as loginPOST } from "@/app/api/auth/login/route";
import { POST as lookupPOST } from "@/app/api/lookup/route";
import { POST as precheckPOST } from "@/app/api/precheck/route";
import { POST as referPOST } from "@/app/api/precheck/refer/route";

const BASE = "http://localhost:3000";

/** Payload vượt giới hạn nhưng vẫn là JSON hợp lệ, có chứa một marker để kiểm tra không bị echo lại. */
function oversizedJson(extra: Record<string, unknown>, targetBytes: number): string {
  const padding = "x".repeat(Math.max(0, targetBytes));
  return JSON.stringify({ ...extra, pad: padding, marker: PAYLOAD_MARKER });
}

function jsonRequest(path: string, body: string): NextRequest {
  return new NextRequest(`${BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "content-length": String(Buffer.byteLength(body)) },
    body,
  });
}

async function expectTooLarge(response: Response) {
  expect(response.status).toBe(413);
  const text = await response.text();
  expect(text).toContain('"too_large"');
  expect(text).not.toContain(PAYLOAD_MARKER);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.checkRateLimit.mockResolvedValue({ allowed: true, remaining: 10, resetAt: new Date(Date.now() + 60_000) });
  mocks.checkLoginThrottle.mockResolvedValue({ allowed: true, dbError: false, retryAfterSeconds: 0 });
  mocks.lookupConfirmedRecipient.mockResolvedValue({ available: true, matched: false });
  mocks.lookupConfirmedDomain.mockResolvedValue({ available: true, matched: false });
  mocks.hasEligibleIndicator.mockResolvedValue(false);
});

describe("API body limits (TASK 039C)", () => {
  it("login: rejects an oversized body with 413 before throttling or session work", async () => {
    const res = await loginPOST(jsonRequest("/api/auth/login", oversizedJson({ email: "a@b.example" }, 9 * 1024)));
    await expectTooLarge(res);
    expect(mocks.checkLoginThrottle).not.toHaveBeenCalled();
    expect(mocks.setSession).not.toHaveBeenCalled();
  });

  it("lookup: rejects an oversized body with 413 before any database query", async () => {
    const res = await lookupPOST(jsonRequest("/api/lookup", oversizedJson({ type: "domain", identifier: "a.example" }, 9 * 1024)));
    await expectTooLarge(res);
    expect(mocks.lookupConfirmedDomain).not.toHaveBeenCalled();
    expect(mocks.hasEligibleIndicator).not.toHaveBeenCalled();
  });

  it("lookup: a valid body near the maximum identifier length is not rejected as too large", async () => {
    const body = JSON.stringify({ type: "domain", identifier: "a".repeat(512) });
    const res = await lookupPOST(jsonRequest("/api/lookup", body));
    expect(res.status).not.toBe(413);
  });

  it("precheck: rejects an oversized body with 413 before calling the AI explainer", async () => {
    const res = await precheckPOST(jsonRequest("/api/precheck", oversizedJson({ recipient: "DEMO-ACC-9001" }, 17 * 1024)));
    await expectTooLarge(res);
    expect(mocks.explainPrecheck).not.toHaveBeenCalled();
    expect(mocks.lookupConfirmedRecipient).not.toHaveBeenCalled();
  });

  it("precheck/refer: rejects an oversized body with 413 before creating a referral", async () => {
    const res = await referPOST(jsonRequest("/api/precheck/refer", oversizedJson({ recipient: "DEMO-ACC-9001" }, 25 * 1024)));
    await expectTooLarge(res);
    expect(mocks.createReferral).not.toHaveBeenCalled();
  });

  it("precheck/refer: a 15 KB signed assessment token is not rejected as too large", async () => {
    const token = "t".repeat(15 * 1024);
    mocks.createReferral.mockResolvedValue({
      caseId: "11111111-1111-4111-8111-111111111111",
      createdAt: new Date("2026-12-03T00:00:00Z"),
      status: "needs_confirmation",
      accessToken: "c".repeat(64),
      replayed: false,
    });
    const body = JSON.stringify({
      recipient: "DEMO-ACC-9001",
      amount_vnd: 50_000_000,
      memo: "Chuyen tien doi soat",
      context: { first_time_recipient: true, typical_amount_vnd: 1_000_000, guided_by_third_party: true },
      idempotency_key: "a".repeat(64),
      requester_secret: "b".repeat(64),
      assessment_token: token,
    });
    const res = await referPOST(jsonRequest("/api/precheck/refer", body));
    expect(res.status).not.toBe(413);
  });
});

describe("advisory AI route body limit (TASK 039C)", () => {
  it("draft: rejects an oversized body with 413 before any AI call or DB write", async () => {
    const aiDraft = vi.fn();
    const dbUpdate = vi.fn();
    const dbGet = vi.fn(async (_id: string) => ({ ok: true, item: { origin: "ai", status: "suggested", updated_at: "2026-12-03T00:00:00.000Z" } }));
    vi.doMock("@/lib/auth/session", () => ({
      requireAnalyst: async () => ({ role: "analyst", userId: "demo-analyst-01" }),
    }));
    vi.doMock("@/lib/advisories/draft", () => ({ draftAdvisoryWithAI: (...args: unknown[]) => aiDraft(...args) }));
    vi.doMock("@/lib/db/queries/advisories", () => ({
      getAdvisoryById: (id: string) => dbGet(id),
      updateAdvisory: (...args: unknown[]) => dbUpdate(...args),
    }));
    const { POST: draftPOST } = await import("@/app/api/advisories/[id]/draft/route");
    const body = oversizedJson({ expected_updated_at: "2026-12-03T00:00:00.000Z" }, 17 * 1024);
    const req = new NextRequest("http://localhost:3000/api/advisories/11111111-1111-4111-8111-111111111111/draft", {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": String(Buffer.byteLength(body)) },
      body,
    });
    const res = await draftPOST(req, { params: Promise.resolve({ id: "11111111-1111-4111-8111-111111111111" }) });
    await expectTooLarge(res);
    expect(aiDraft).not.toHaveBeenCalled();
    expect(dbUpdate).not.toHaveBeenCalled();
    vi.doUnmock("@/lib/advisories/draft");
    vi.doUnmock("@/lib/db/queries/advisories");
    vi.doUnmock("@/lib/auth/session");
  });
});
