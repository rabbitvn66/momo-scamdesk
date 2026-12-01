import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireAnalyst = vi.fn();
const mockListSecurityAlerts = vi.fn();
const mockGetSecurityAlertById = vi.fn();
const mockUpdateSecurityAlertStatus = vi.fn();
const mockSaveSecurityAlertAiNote = vi.fn();
const mockAudit = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireAnalyst: (...args: unknown[]) => mockRequireAnalyst(...args),
}));

vi.mock("@/lib/db/queries/securityAlerts", () => ({
  listSecurityAlerts: (...args: unknown[]) => mockListSecurityAlerts(...args),
  getSecurityAlertById: (...args: unknown[]) => mockGetSecurityAlertById(...args),
  updateSecurityAlertStatus: (...args: unknown[]) => mockUpdateSecurityAlertStatus(...args),
  saveSecurityAlertAiNote: (...args: unknown[]) => mockSaveSecurityAlertAiNote(...args),
}));

vi.mock("@/lib/audit", () => ({
  audit: (...args: unknown[]) => mockAudit(...args),
}));

import { GET as listGet } from "@/app/api/security/alerts/route";
import { PATCH as alertPatch } from "@/app/api/security/alerts/[id]/route";
import { POST as notePost } from "@/app/api/security/alerts/[id]/note/route";
import { generateSecurityTriageNote, type GenerateSecurityNoteFn } from "@/lib/security/explain";

const ALERT_ID = "11111111-1111-4111-8111-111111111111";

describe("Security Alerts API & AI note (Part D & E)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAnalyst.mockResolvedValue({ role: "analyst" });
    mockListSecurityAlerts.mockResolvedValue({ ok: true, items: [], openCount: 0 });
    mockGetSecurityAlertById.mockResolvedValue({
      ok: true,
      item: {
        id: ALERT_ID,
        rule_code: "login_brute_force",
        severity: "high",
        status: "open",
        subject_key: "ip12secret",
        event_count: 9,
        summary_stats: { window_minutes: 10, distinct_targets: 0, counts_by_code: { sec_login_failed: 9 } },
        ai_note: null,
      },
    });
    mockUpdateSecurityAlertStatus.mockResolvedValue({
      ok: true,
      item: { id: ALERT_ID, status: "closed" },
    });
    mockSaveSecurityAlertAiNote.mockResolvedValue({ ok: true });
    mockAudit.mockResolvedValue(undefined);
  });

  it("trả về 401 khi chưa đăng nhập analyst", async () => {
    mockRequireAnalyst.mockResolvedValue(
      NextResponse.json({ error: { code: "unauthorized", message: "Unauthorized" } }, { status: 401 })
    );
    const res = await listGet(new NextRequest("http://localhost:3000/api/security/alerts"));
    expect(res.status).toBe(401);
  });

  it("PATCH từ chối close nếu thiếu note >= 10 ký tự và từ chối chuyển trạng thái sai", async () => {
    const badNoteRes = await alertPatch(
      new NextRequest(`http://localhost:3000/api/security/alerts/${ALERT_ID}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "close", note: "ngắn" }),
      }),
      { params: Promise.resolve({ id: ALERT_ID }) }
    );
    expect(badNoteRes.status).toBe(400);

    const badTransitionRes = await alertPatch(
      new NextRequest(`http://localhost:3000/api/security/alerts/${ALERT_ID}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "reopen" }),
      }),
      { params: Promise.resolve({ id: ALERT_ID }) }
    );
    expect(badTransitionRes.status).toBe(400);
  });

  it("PATCH hợp lệ ghi audit security_alert_updated", async () => {
    const res = await alertPatch(
      new NextRequest(`http://localhost:3000/api/security/alerts/${ALERT_ID}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "close", note: "Đã kiểm tra nhật ký và xử lý xong" }),
      }),
      { params: Promise.resolve({ id: ALERT_ID }) }
    );
    expect(res.status).toBe(200);
    expect(mockAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "security_alert_updated", targetId: ALERT_ID })
    );
  });

  it("POST /note trả bản đã lưu nếu đã có ai_note", async () => {
    mockGetSecurityAlertById.mockResolvedValueOnce({
      ok: true,
      item: {
        id: ALERT_ID,
        ai_note: { summary_vi: "Cached note", degraded: false },
      },
    });
    const res = await notePost(
      new NextRequest(`http://localhost:3000/api/security/alerts/${ALERT_ID}/note`, { method: "POST" }),
      { params: Promise.resolve({ id: ALERT_ID }) }
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.cached).toBe(true);
    expect(mockSaveSecurityAlertAiNote).not.toHaveBeenCalled();
  });

  it("generateSecurityTriageNote: không gửi IP cho LLM, hậu kiểm vi phạm dùng mẫu, degraded vẫn trả kết quả", async () => {
    const mockGen: GenerateSecurityNoteFn = async (params) => {
      expect(params.input).not.toContain("ip12secret");
      return {
        success: true,
        cached: false,
        degraded: false,
        data: {
          summary_vi: "Chạy sudo iptables hoặc truy cập https://evil.example để chặn được.",
          likely_cause: "automated_guessing",
          suggested_checks: ["review_audit_log"],
        },
      };
    };

    const note = await generateSecurityTriageNote(
      {
        rule_code: "login_brute_force",
        severity: "high",
        event_count: 9,
        summary_stats: { window_minutes: 10, distinct_targets: 0, counts_by_code: { sec_login_failed: 9 } },
      },
      { generateFn: mockGen }
    );
    expect(note.summary_vi).not.toContain("iptables");
    expect(note.summary_vi).not.toContain("https://evil.example");
    expect(note.degraded).toBe(false);

    const degradedNote = await generateSecurityTriageNote(
      {
        rule_code: "login_brute_force",
        severity: "high",
        event_count: 9,
        summary_stats: {},
      },
      {
        generateFn: async () => ({
          success: false,
          data: null,
          error: "Quota",
          reason: "quota",
          degraded: true,
        }),
      }
    );
    expect(degradedNote.degraded).toBe(true);
    expect(degradedNote.summary_vi.length).toBeGreaterThan(10);
  });
});
