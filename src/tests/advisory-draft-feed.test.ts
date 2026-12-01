import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  draftAdvisoryWithAI,
  sanitizeSnippetForDraft,
  type GenerateAdvisoryDraftFn,
} from "@/lib/advisories/draft";

const mockCheckRateLimit = vi.fn();
const mockListPublicFeed = vi.fn();

vi.mock("@/lib/ratelimit", () => ({
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
  hashIp: (ip: string) => `hash_${ip}`,
}));

vi.mock("@/lib/db/queries/advisories", () => ({
  listPublicFeedAdvisories: (...args: unknown[]) => mockListPublicFeed(...args),
}));

vi.mock("@/lib/security/events", () => ({
  recordSecurityEvent: vi.fn().mockResolvedValue(undefined),
}));

import { GET as feedGet } from "@/app/api/alerts/feed/route";

describe("draftAdvisoryWithAI & /api/alerts/feed", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckRateLimit.mockResolvedValue({
      allowed: true,
      remaining: 19,
      resetAt: new Date(Date.now() + 60_000),
    });
    mockListPublicFeed.mockResolvedValue({
      ok: true,
      items: [
        {
          id: "SECRET_INTERNAL_ID",
          review_note: "SECRET_REVIEW_NOTE",
          created_by: "SECRET_CREATOR",
          title: "Cảnh báo mẫu",
          category: "fraud",
          scenario_family: "police_impersonation",
          origin: "system_cases",
          content: { hook: "Mở đầu" },
          evidence: { total: 5, window_days: 7 },
          sources: null,
          published_at: new Date("2026-12-01T10:00:00.000Z"),
        },
      ],
    });
  });

  it("sanitizeSnippetForDraft loại bỏ URL, email, mã DEMO-* và số >= 6 chữ số", () => {
    const cleaned = sanitizeSnippetForDraft(
      "Gửi DEMO-ACC-9999 tại https://evil.example hoặc mail@a.example số 12345678"
    );
    expect(cleaned).not.toContain("DEMO-ACC-9999");
    expect(cleaned).not.toContain("https://evil.example");
    expect(cleaned).not.toContain("mail@a.example");
    expect(cleaned).not.toContain("12345678");
  });

  it("draftAdvisoryWithAI fallback sang template khi LLM lỗi hoặc vi phạm lint", async () => {
    const failGen: GenerateAdvisoryDraftFn = async () => ({
      success: false,
      data: null,
      error: "Quota",
      reason: "quota",
      degraded: true,
    });
    const res = await draftAdvisoryWithAI(
      { scenario_family: "police_impersonation", category: "fraud", evidence: {} },
      [],
      { generateFn: failGen }
    );
    expect(res.ai_meta.degraded).toBe(true);
    expect(res.content.is_composite).toBe(true);
  });

  it("GET /api/alerts/feed không lộ trường nội bộ và trả 429 khi vượt rate limit", async () => {
    const res = await feedGet(new NextRequest("http://localhost:3000/api/alerts/feed"));
    expect(res.status).toBe(200);
    const text = JSON.stringify(await res.json());
    expect(text).not.toContain("SECRET_INTERNAL_ID");
    expect(text).not.toContain("SECRET_REVIEW_NOTE");
    expect(text).not.toContain("SECRET_CREATOR");

    mockCheckRateLimit.mockResolvedValueOnce({
      allowed: false,
      remaining: 0,
      resetAt: new Date(Date.now() + 60_000),
    });
    const limited = await feedGet(new NextRequest("http://localhost:3000/api/alerts/feed"));
    expect(limited.status).toBe(429);
  });
});
