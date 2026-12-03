import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildTemplateAdvisoryContent } from "@/lib/advisories/draft";

const mockRequireAnalyst = vi.fn();
const mockGetAdvisoryById = vi.fn();
const mockUpdateAdvisory = vi.fn();
const mockAudit = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireAnalyst: (...args: unknown[]) => mockRequireAnalyst(...args),
}));

vi.mock("@/lib/db/queries/advisories", () => ({
  getAdvisoryById: (...args: unknown[]) => mockGetAdvisoryById(...args),
  updateAdvisory: (...args: unknown[]) => mockUpdateAdvisory(...args),
}));

vi.mock("@/lib/audit", () => ({
  audit: (...args: unknown[]) => mockAudit(...args),
}));

import { POST as publishPost } from "@/app/api/advisories/[id]/publish/route";

const ADV_ID = "11111111-1111-4111-8111-111111111111";
const UPDATED_AT = "2026-12-03T00:00:00.000Z";

describe("POST /api/advisories/[id]/publish", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAnalyst.mockResolvedValue({ role: "analyst", userId: "demo-analyst-01" });
    mockGetAdvisoryById.mockResolvedValue({
      ok: true,
      item: {
        id: ADV_ID,
        updated_at: new Date(UPDATED_AT),
        title: "Cảnh báo cuộc gọi mạo danh",
        status: "draft",
        audience: "public",
        origin: "system_cases",
        category: "fraud",
        content: buildTemplateAdvisoryContent("police_impersonation"),
        evidence: { total: 3, confirmed_count: 2 },
        review_note: null,
      },
    });
    mockUpdateAdvisory.mockResolvedValue({
      ok: true,
      item: { id: ADV_ID, status: "published", category: "fraud", audience: "public" },
    });
    mockAudit.mockResolvedValue(undefined);
  });

  it("trả 401 khi chưa đăng nhập", async () => {
    mockRequireAnalyst.mockResolvedValueOnce(
      NextResponse.json({ error: { code: "unauthorized", message: "Unauthorized" } }, { status: 401 })
    );
    const res = await publishPost(
      new NextRequest(`http://localhost:3000/api/advisories/${ADV_ID}/publish`, {
        method: "POST",
        body: JSON.stringify({ confirm_no_identifiers: true, review_note: "Đã kiểm tra kỹ" }),
      }),
      { params: Promise.resolve({ id: ADV_ID }) }
    );
    expect(res.status).toBe(401);
  });

  it("chặn xuất bản nếu chưa đủ ngưỡng k-ẩn danh (C4)", async () => {
    mockGetAdvisoryById.mockResolvedValueOnce({
      ok: true,
      item: {
        id: ADV_ID,
        updated_at: new Date(UPDATED_AT),
        title: "Cảnh báo cuộc gọi mạo danh",
        status: "draft",
        audience: "public",
        origin: "system_cases",
        category: "fraud",
        content: buildTemplateAdvisoryContent("police_impersonation"),
        evidence: { total: 2, confirmed_count: 1 },
        review_note: null,
      },
    });
    const res = await publishPost(
      new NextRequest(`http://localhost:3000/api/advisories/${ADV_ID}/publish`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          confirm_no_identifiers: true,
          expected_updated_at: UPDATED_AT,
          review_note: "Đã kiểm tra kỹ nội dung",
        }),
      }),
      { params: Promise.resolve({ id: ADV_ID }) }
    );
    expect(res.status).toBe(400);
  });

  it("xuất bản hợp lệ và ghi audit không chứa nội dung", async () => {
    const res = await publishPost(
      new NextRequest(`http://localhost:3000/api/advisories/${ADV_ID}/publish`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          confirm_no_identifiers: true,
          expected_updated_at: UPDATED_AT,
          review_note: "Đã kiểm tra kỹ nội dung",
        }),
      }),
      { params: Promise.resolve({ id: ADV_ID }) }
    );
    expect(res.status).toBe(200);
    expect(mockUpdateAdvisory).toHaveBeenCalledWith(
      ADV_ID,
      expect.objectContaining({ status: "published" }),
      expect.objectContaining({ updated_at: new Date(UPDATED_AT) }),
      expect.objectContaining({ action: "advisory_published" })
    );
  });
});
