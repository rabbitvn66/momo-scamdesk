import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockCheckRateLimit = vi.fn();
const mockLookupConfirmedRecipient = vi.fn();
const mockInsertCase = vi.fn();
const mockInsertEntities = vi.fn();
const mockLogAuditEvent = vi.fn();

vi.mock("@/lib/ratelimit", () => ({
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
  hashIp: (ip: string) => `hash_${ip}`,
}));

vi.mock("@/lib/db/queries/precheck", () => ({
  lookupConfirmedRecipient: (...args: unknown[]) => mockLookupConfirmedRecipient(...args),
}));

vi.mock("@/lib/db/queries/cases", () => ({
  insertCase: (...args: unknown[]) => mockInsertCase(...args),
}));

vi.mock("@/lib/db/queries/entities", () => ({
  insertEntities: (...args: unknown[]) => mockInsertEntities(...args),
}));

vi.mock("@/lib/db/queries/audit", () => ({
  logAuditEvent: (...args: unknown[]) => mockLogAuditEvent(...args),
}));

import { POST as referPost } from "@/app/api/precheck/refer/route";

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost:3000/api/precheck/refer", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "127.0.0.1" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/precheck/refer (Stage 3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckRateLimit.mockResolvedValue({
      allowed: true,
      remaining: 19,
      resetAt: new Date(Date.now() + 60_000),
    });
    mockLookupConfirmedRecipient.mockResolvedValue({ available: true, matched: false });
    mockInsertCase.mockResolvedValue("case-uuid-123");
    mockInsertEntities.mockResolvedValue(undefined);
    mockLogAuditEvent.mockResolvedValue(undefined);
  });

  it("trả về 429 khi vượt rate limit", async () => {
    mockCheckRateLimit.mockResolvedValue({
      allowed: false,
      remaining: 0,
      resetAt: new Date(Date.now() + 60_000),
    });

    const res = await referPost(
      makeRequest({
        recipient: "DEMO-ACC-9001",
        amount_vnd: 50_000_000,
        memo: "test",
        context: {
          first_time_recipient: true,
          typical_amount_vnd: 1_000_000,
          guided_by_third_party: true,
        },
      })
    );
    expect(res.status).toBe(429);
    expect(mockInsertCase).not.toHaveBeenCalled();
  });

  it("tính lại điểm trên server, bỏ qua level từ client và từ chối mức low", async () => {
    const res = await referPost(
      makeRequest({
        recipient: "DEMO-PHONE-0001",
        amount_vnd: 150_000,
        memo: "Tien an trua",
        level: "high", // client giả mạo
        context: {
          first_time_recipient: false,
          typical_amount_vnd: 200_000,
          guided_by_third_party: false,
        },
      })
    );
    expect(res.status).toBe(400);
    expect(mockInsertCase).not.toHaveBeenCalled();
  });

  it("tạo ca synthetic với entity needs_confirmation=true và ghi audit cho mức high", async () => {
    const res = await referPost(
      makeRequest({
        recipient: "DEMO-ACC-9001",
        amount_vnd: 50_000_000,
        memo: "Chuyen tien doi soat",
        context: {
          first_time_recipient: true,
          typical_amount_vnd: 1_000_000,
          guided_by_third_party: true,
        },
      })
    );
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.case_id).toBe("case-uuid-123");

    expect(mockInsertCase).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "reporter",
        is_synthetic: true,
        status: "ready",
      })
    );
    expect(mockInsertEntities).toHaveBeenCalledWith([
      expect.objectContaining({
        case_id: "case-uuid-123",
        needs_confirmation: true,
        lookup_eligible: false,
      }),
    ]);
    expect(mockLogAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        target_id: "case-uuid-123",
        action: "precheck_referred",
      })
    );
  });
});
