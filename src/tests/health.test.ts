import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as publicHealth } from "@/app/api/health/route";
import { GET as details } from "@/app/api/health/details/route";
import { readDatabaseHealth, HEALTH_TABLES } from "@/lib/db/queries/health";
import { requireAnalyst } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { buildHealthDetails, HEALTH_ENV_NAMES } from "@/lib/health/checks";
import { generateStructured } from "@/lib/ai/adapter";

vi.mock("@/lib/db/queries/health", () => ({ HEALTH_TABLES: ["cases", "entities", "security_alerts", "security_reports"], readDatabaseHealth: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireAnalyst: vi.fn() }));
vi.mock("@/lib/ai/adapter", () => ({ generateStructured: vi.fn() }));
const database = { connected: true, tables: HEALTH_TABLES, counts: { cases: 12, eligible: 3, confirmed: 2 }, limited: false };
beforeEach(() => { vi.mocked(readDatabaseHealth).mockResolvedValue(database); vi.mocked(requireAnalyst).mockResolvedValue({ role: "analyst" }); });
afterEach(() => { expect(generateStructured).not.toHaveBeenCalled(); vi.clearAllMocks(); vi.unstubAllEnvs(); });

describe("minimal public health", () => {
  it("only returns status and checked_at, with a hashed IP and no-store", async () => {
    const response = await publicHealth(new NextRequest("http://localhost/api/health", { headers: { "x-real-ip": "192.0.2.21" } }));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual(["checked_at", "status"]);
    expect(body.status).toBe("ok");
    expect(readDatabaseHealth).toHaveBeenCalledWith(expect.stringMatching(/^[a-f0-9]{64}$/));
    expect(JSON.stringify(body)).not.toMatch(/DATABASE_URL|security_reports|192\.0\.2/);
  });
  it("DB exceptions return a minimal controlled 503", async () => {
    vi.mocked(readDatabaseHealth).mockRejectedValue(new Error("SENTINEL-DB-SECRET"));
    const response = await publicHealth(new NextRequest("http://localhost/api/health"));
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.status).toBe("degraded");
    expect(Object.keys(body).sort()).toEqual(["checked_at", "status"]);
    expect(JSON.stringify(body)).not.toContain("SENTINEL");
  });
  it("limits public checks without exposing internal rate-limit details", async () => {
    vi.mocked(readDatabaseHealth).mockResolvedValue({ ...database, limited: true });
    const response = await publicHealth(new NextRequest("http://localhost/api/health"));
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(await response.json()).toMatchObject({ status: "degraded" });
  });
});

describe("analyst-only health details", () => {
  it("refuses anonymous requests before accessing the DB", async () => {
    vi.mocked(requireAnalyst).mockResolvedValue(createErrorResponse("unauthorized", "Yêu cầu đăng nhập"));
    expect((await details()).status).toBe(401);
    expect(readDatabaseHealth).not.toHaveBeenCalled();
  });
  it("returns names and booleans without values, lengths, model strings or secrets", async () => {
    for (const name of HEALTH_ENV_NAMES) vi.stubEnv(name, `SENTINEL-PRIVATE-${name}`.repeat(3));
    const response = await details();
    const body = await response.json();
    expect(JSON.stringify(body)).not.toContain("SENTINEL");
    expect(body.checks).toEqual(expect.arrayContaining([expect.objectContaining({ code: "DATABASE_URL", ok: true }), expect.objectContaining({ code: "SESSION_SECRET", ok: true })]));
    expect(body.checks).toEqual(expect.arrayContaining([expect.objectContaining({ code: "COUNT_CASES", note_vi: "Số ca: 12." })]));
  });
  it("identifies missing names, short signing secrets, missing tables and failed counts", () => {
    const report = buildHealthDetails({ SESSION_SECRET: "SENTINEL" }, { connected: true, tables: ["cases"], counts: null, limited: false });
    expect(report.status).toBe("degraded");
    expect(report.checks).toEqual(expect.arrayContaining([expect.objectContaining({ code: "SESSION_SECRET", ok: false }), expect.objectContaining({ code: "TABLE_security_reports", ok: false }), expect.objectContaining({ code: "COUNT_CASES", ok: false })]));
    expect(JSON.stringify(report)).not.toContain("SENTINEL");
  });
  it("does not throw on database failure", async () => {
    vi.mocked(readDatabaseHealth).mockRejectedValue(new Error("SENTINEL-PRIVATE"));
    const response = await details();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.status).toBe("degraded");
    expect(JSON.stringify(body)).not.toContain("SENTINEL");
  });
});
