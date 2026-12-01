import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth/session", () => ({ requireAnalyst: vi.fn() }));
vi.mock("@/lib/ratelimit", () => ({
  hashIp: () => "DEMO-hash",
  checkRateLimit: async () => ({ allowed: true }),
}));
vi.mock("@/lib/security/events", () => ({ recordSecurityEvent: vi.fn() }));
vi.mock("@/lib/audit", () => ({ audit: vi.fn() }));
vi.mock("@/lib/db/queries/caseFiles", () => ({ insertCaseFile: vi.fn() }));
vi.mock("@/lib/db/queries/cases", () => ({
  getCasesList: vi.fn(), insertCase: vi.fn(), updateCaseStatusDegraded: vi.fn(),
}));
vi.mock("@/lib/cases/process", () => ({ processCase: vi.fn() }));
vi.mock("@/lib/cases/review", () => ({ buildReporterReview: vi.fn() }));

import { POST } from "@/app/api/cases/route";
import { insertCase, updateCaseStatusDegraded } from "@/lib/db/queries/cases";
import { processCase } from "@/lib/cases/process";
import { buildReporterReview } from "@/lib/cases/review";

function request(signal?: AbortSignal) {
  const body = new FormData();
  body.set("text", "Báo cáo DEMO-ACC-001");
  return new NextRequest("http://localhost/api/cases", { method: "POST", body, signal });
}

describe("report failure recovery", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(insertCase).mockResolvedValue("DEMO-case");
    vi.mocked(buildReporterReview).mockResolvedValue({
      summary: null, status: "degraded", entities: [],
      needs_confirmation_fields: [], degraded: true, notices: [],
    });
  });

  it("persists degraded after an unexpected pipeline rejection", async () => {
    vi.mocked(processCase).mockRejectedValue(new Error("DEMO-private-database-error"));
    const response = await POST(request());
    expect(updateCaseStatusDegraded).toHaveBeenCalledWith("DEMO-case");
    expect(response.status).toBe(201);
    expect(await response.text()).not.toContain("DEMO-private-database-error");
  });

  it("returns a standard error when recovery cannot reach the database", async () => {
    vi.mocked(processCase).mockRejectedValue(new Error("DEMO-private"));
    vi.mocked(updateCaseStatusDegraded).mockRejectedValue(new Error("DEMO-private"));
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: "db_unavailable" } });
  });

  it("returns a standard error when reading the review fails", async () => {
    vi.mocked(buildReporterReview).mockRejectedValue(new Error("DEMO-private"));
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("DEMO-private");
  });

  it("does not insert when the request was already cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    expect((await POST(request(controller.signal))).status).toBe(400);
    expect(insertCase).not.toHaveBeenCalled();
  });

  it("does not expose a database insert error", async () => {
    vi.mocked(insertCase).mockRejectedValue(new Error("DEMO-private"));
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("DEMO-private");
    expect(processCase).not.toHaveBeenCalled();
  });

  it("documents duplicate submissions as two separate cases", async () => {
    vi.mocked(insertCase).mockResolvedValueOnce("DEMO-first").mockResolvedValueOnce("DEMO-second");
    const first = await POST(request());
    const second = await POST(request());
    expect((await first.json()).id).toBe("DEMO-first");
    expect((await second.json()).id).toBe("DEMO-second");
    expect(insertCase).toHaveBeenCalledTimes(2);
  });
});
