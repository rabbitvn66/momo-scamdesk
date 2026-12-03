import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ set: vi.fn(), audit: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ db: {
  update: () => ({ set: (value: unknown) => { state.set(value); return { where: async () => undefined }; } }),
} }));
vi.mock("@/lib/audit", () => ({ audit: state.audit }));
vi.mock("@/lib/ai/adapter", () => ({ generateStructured: vi.fn() }));
vi.mock("@/lib/db/queries/cases", () => ({ getCaseById: vi.fn() }));
vi.mock("@/lib/db/queries/caseFiles", () => ({
  markCaseFilesExpired: async () => 0, getCaseFilesForProcessing: async () => [],
}));
vi.mock("@/lib/ratelimit", () => ({ hashIp: () => "DEMO-hash", checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/security/events", () => ({ computeTargetHash: () => "DEMO-target-hash", recordSecurityEvent: vi.fn() }));
vi.mock("@/lib/db/queries/precheck", () => ({ lookupConfirmedRecipient: vi.fn(), lookupConfirmedDomain: vi.fn() }));
vi.mock("@/lib/config/env", () => ({ getSessionSecret: () => "local-unit-test-session-secret-at-least-32-characters" }));

import { generateStructured } from "@/lib/ai/adapter";
import { getCaseById } from "@/lib/db/queries/cases";
import { lookupConfirmedRecipient } from "@/lib/db/queries/precheck";
import { processCase } from "@/lib/cases/process";
import { POST } from "@/app/api/precheck/route";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCaseById).mockResolvedValue({
    id: "DEMO-case", source: "reporter", is_synthetic: true, status: "processing",
    raw_text: "Báo cáo DEMO", summary: null, tactic_profile: null, scenario_family: null,
    amount_vnd: null, transaction_time: null, field_state: null, urgency_score: null,
    owner: null, due_at: null, outcome: null, prompt_version: null, model_name: null,
    created_at: new Date(), updated_at: new Date(), closed_at: null,
  });
  vi.mocked(lookupConfirmedRecipient).mockResolvedValue({ available: true, matched: true });
});

function precheckRequest() {
  return new NextRequest("http://localhost/api/precheck", { method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "192.0.2.46" },
    body: JSON.stringify({ recipient: "DEMO-ACC-001", amount_vnd: 50_000_000, memo: "DEMO",
      context: { first_time_recipient: true, typical_amount_vnd: 100_000, guided_by_third_party: true } }),
  });
}

describe.each(["timeout", "invalid_output", "quota", "provider_error"] as const)("AI failure: %s", (reason) => {
  beforeEach(() => vi.mocked(generateStructured).mockResolvedValue({
    success: false, data: null, reason, error: "DEMO-private-provider-error", degraded: true,
  }));

  it("persists report degraded via the real extraction pipeline", async () => {
    await expect(processCase("DEMO-case")).resolves.toBeUndefined();
    expect(state.set).toHaveBeenCalledWith(expect.objectContaining({ status: "degraded" }));
    expect(state.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "extract_degraded" }));
  });

  it("keeps deterministic precheck risk and provides fallback feedback", async () => {
    const response = await POST(precheckRequest());
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ level: "high", degraded: true, illustrative: true });
    expect(typeof body.assessment_token).toBe("string");
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(body.explanation_vi.length).toBeGreaterThan(0);
    expect(JSON.stringify(body)).not.toContain("DEMO-private-provider-error");
  });
});

it("precheck survives unavailable intelligence without claiming a match", async () => {
  vi.mocked(lookupConfirmedRecipient).mockResolvedValue({ available: false, matched: false });
  vi.mocked(generateStructured).mockResolvedValue({ success: false, data: null, reason: "quota", error: "DEMO", degraded: true });
  const response = await POST(precheckRequest());
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ intel_available: false, degraded: true });
});
