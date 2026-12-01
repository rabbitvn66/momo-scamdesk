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
  getCasesList: vi.fn(), insertCase: vi.fn(), updateCaseStatusDegraded: vi.fn(), discardUnprocessedCase: vi.fn(),
}));
vi.mock("@/lib/cases/process", () => ({ processCase: vi.fn() }));
vi.mock("@/lib/cases/review", () => ({ buildReporterReview: vi.fn() }));

import { POST } from "@/app/api/cases/route";
import { insertCase, updateCaseStatusDegraded, discardUnprocessedCase } from "@/lib/db/queries/cases";
import { insertCaseFile } from "@/lib/db/queries/caseFiles";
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
    vi.mocked(discardUnprocessedCase).mockResolvedValue(undefined);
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

  it("finishes recovery if cancellation occurs after persistence", async () => {
    const controller = new AbortController();
    vi.mocked(processCase).mockImplementation(async () => {
      controller.abort();
      throw new DOMException("DEMO cancelled", "AbortError");
    });
    const response = await POST(request(controller.signal));
    expect(response.status).toBe(201);
    expect(updateCaseStatusDegraded).toHaveBeenCalledWith("DEMO-case");
    expect(await response.json()).toMatchObject({ status: "degraded" });
  });

  it("does not expose a database insert error", async () => {
    vi.mocked(insertCase).mockRejectedValue(new Error("DEMO-private"));
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("DEMO-private");
    expect(processCase).not.toHaveBeenCalled();
  });

  it("removes a newly inserted processing case when its attachment cannot be saved", async () => {
    vi.mocked(insertCaseFile).mockRejectedValue(new Error("DEMO-private-file-error"));
    const body = new FormData();
    body.set("image", new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }), "DEMO.png");
    const response = await POST(new NextRequest("http://localhost/api/cases", { method: "POST", body }));
    expect(response.status).toBe(503);
    expect(discardUnprocessedCase).toHaveBeenCalledWith("DEMO-case");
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
