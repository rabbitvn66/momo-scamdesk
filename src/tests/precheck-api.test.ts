import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRateLimit = vi.fn();
const mockCreateReferral = vi.fn();
const mockVerifyAssessment = vi.fn();
vi.mock("@/lib/ratelimit", () => ({ checkRateLimit: (...args: unknown[]) => mockRateLimit(...args), hashIp: () => "ip-hash" }));
vi.mock("@/lib/precheck/assessment", () => ({
  verifyAssessment: (...args: unknown[]) => mockVerifyAssessment(...args),
  AssessmentError: class AssessmentError extends Error {},
}));
vi.mock("@/lib/precheck/referral", () => ({
  createReferral: (...args: unknown[]) => mockCreateReferral(...args),
  ReferralConflict: class ReferralConflict extends Error {},
  ReferralInvalidInput: class ReferralInvalidInput extends Error {},
  ReferralLowRisk: class ReferralLowRisk extends Error {},
}));
vi.mock("@/lib/config/env", () => ({ getSessionSecret: () => "local-unit-test-session-secret-at-least-32-characters" }));
vi.mock("@/lib/security/events", () => ({ recordSecurityEvent: vi.fn() }));

import { POST } from "@/app/api/precheck/refer/route";

const credentials = { idempotency_key: "a".repeat(64), requester_secret: "b".repeat(64) };
const high = { recipient: "DEMO-ACC-9001", amount_vnd: 50_000_000, memo: "Chuyen tien doi soat",
  context: { first_time_recipient: true, typical_amount_vnd: 1_000_000, guided_by_third_party: true },
  assessment_token: "signed-assessment", ...credentials };
const request = (body: unknown) => new NextRequest("http://localhost:3000/api/precheck/refer", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});

describe("POST /api/precheck/refer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRateLimit.mockResolvedValue({ allowed: true, resetAt: new Date(Date.now() + 60_000) });
    mockVerifyAssessment.mockReturnValue({ level: "high", score: 75, signals: [], config_version: "precheck_config_v2",
      illustrative: true, intel_available: true, friction: [] });
    mockCreateReferral.mockResolvedValue({ caseId: "11111111-1111-4111-8111-111111111111",
      createdAt: new Date("2026-12-03T00:00:00Z"), status: "needs_confirmation", accessToken: "c".repeat(64), replayed: false });
  });

  it("limits requests before writing", async () => {
    mockRateLimit.mockResolvedValue({ allowed: false, resetAt: new Date(Date.now() + 60_000) });
    expect((await POST(request(high))).status).toBe(429);
    expect(mockCreateReferral).not.toHaveBeenCalled();
  });

  it("uses the signed assessment and rejects a low result despite client claim", async () => {
    const { ReferralLowRisk } = await import("@/lib/precheck/referral");
    mockCreateReferral.mockImplementationOnce(async (...args: unknown[]) => {
      const assess = args[4] as () => Promise<{ scored: { level: string } }>;
      expect((await assess()).scored.level).toBe("low");
      throw new ReferralLowRisk("Mức rủi ro thấp");
    });
    mockVerifyAssessment.mockReturnValueOnce({ level: "low", score: 0, signals: [], config_version: "precheck_config_v2",
      illustrative: true, intel_available: true, friction: [] });
    const low = { ...high, recipient: "DEMO-PHONE-0001", amount_vnd: 150_000, memo: "Tien an trua",
      level: "high", context: { first_time_recipient: false, typical_amount_vnd: 200_000, guided_by_third_party: false } };
    expect((await POST(request(low))).status).toBe(400);
    expect(mockCreateReferral).toHaveBeenCalledTimes(1);
    expect(mockVerifyAssessment).toHaveBeenCalledWith(expect.objectContaining({ recipient: low.recipient }),
      "signed-assessment", expect.any(String));
  });

  it("requires two random secrets and returns only a private token-bearing success", async () => {
    expect((await POST(request({ ...high, requester_secret: undefined }))).status).toBe(400);
    const response = await POST(request({ ...high, level: "low", score: 0 }));
    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(await response.json()).toMatchObject({ case_id: "11111111-1111-4111-8111-111111111111",
      access_token: "c".repeat(64), status: "needs_confirmation" });
    expect(mockCreateReferral).toHaveBeenCalledWith(expect.objectContaining({ recipient: high.recipient }),
      credentials.idempotency_key, credentials.requester_secret, expect.any(String), expect.any(Function));
    const assess = mockCreateReferral.mock.calls[0]?.[4] as () => Promise<{ scored: { level: string } }>;
    expect((await assess()).scored.level).toBe("high");
  });
});
