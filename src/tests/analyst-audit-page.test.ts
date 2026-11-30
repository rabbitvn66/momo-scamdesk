import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AuditPage from "@/app/analyst/audit/page";
import { getSession } from "@/lib/auth/session";
import { getAuditEventsPage } from "@/lib/db/queries/audit";

vi.mock("@/lib/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/db/queries/audit", () => ({ getAuditEventsPage: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.mocked(getSession).mockResolvedValue({ role: "analyst" });
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("audit server page", () => {
  it("checks the session before reading any audit rows", async () => {
    vi.mocked(getSession).mockResolvedValue({ role: "anonymous" });
    await expect(AuditPage({ searchParams: Promise.resolve({}) })).rejects.toThrow(
      "redirect:/analyst/login"
    );
    expect(getAuditEventsPage).not.toHaveBeenCalled();
  });
  it("passes filters to the DB reader and renders safe details and pagination", async () => {
    vi.mocked(getAuditEventsPage).mockResolvedValue({
      hasNext: true,
      events: [
        {
          id: "DEMO-AUDIT-01",
          actor: "ai",
          action: "extract_case",
          target_type: "case",
          target_id: "DEMO-CASE-01",
          created_at: new Date("2026-11-29T01:00:00Z"),
          detail: { raw_text: "PRIVATE INPUT", result: "ok" },
        },
      ],
    });
    const html = renderToStaticMarkup(
      await AuditPage({
        searchParams: Promise.resolve({ actor: "ai", action: "extract_case", page: "2" }),
      })
    );
    expect(getAuditEventsPage).toHaveBeenCalledWith({
      actor: "ai",
      action: "extract_case",
      page: 2,
    });
    expect(html).toContain("Trang trước");
    expect(html).toContain("Trang tiếp");
    expect(html).toContain("extract_case");
    expect(html).not.toContain("PRIVATE INPUT");
    expect(html).not.toContain("DEMO-CASE-01");
  });
  it("shows a generic DB failure without leaking connection details", async () => {
    vi.mocked(getAuditEventsPage).mockRejectedValue(new Error("PRIVATE CONNECTION STRING"));
    const html = renderToStaticMarkup(await AuditPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("Không thể tải nhật ký");
    expect(html).not.toContain("PRIVATE CONNECTION");
  });
});
