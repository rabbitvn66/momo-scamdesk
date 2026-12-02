import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createSessionToken } from "@/lib/auth/session";
import { GET, POST } from "@/app/api/admin/drills/route";
import { POST as cancel } from "@/app/api/admin/drills/[id]/cancel/route";
import { createDrillAssignment, listDrillAssignments, cancelDrillAssignment, type DrillAssignment } from "@/lib/db/queries/drills";
import { getDrillAuditEvents } from "@/lib/db/queries/audit";

const cookie = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: () => cookie.value ? { value: cookie.value } : undefined })) }));
vi.mock("@/lib/db/queries/drills", () => ({ createDrillAssignment: vi.fn(), listDrillAssignments: vi.fn(), cancelDrillAssignment: vi.fn() }));
vi.mock("@/lib/db/queries/audit", () => ({ getDrillAuditEvents: vi.fn() }));
const id = "11111111-1111-4111-8111-111111111111";
const row: DrillAssignment = { id, scenario_version: "staff_helpdesk.v1", status: "pending", created_by: "admin-one", created_at: new Date(), started_at: null, completed_at: null, result: null, is_synthetic: true };
const request = (body: unknown = { scenario_version: "staff_helpdesk.v1" }) => new NextRequest("http://localhost/api/admin/drills", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "DEMO-admin-tests-32-character-signing-secret"); cookie.value = undefined;
  vi.mocked(createDrillAssignment).mockResolvedValue(row);
  vi.mocked(listDrillAssignments).mockResolvedValue([]);
  vi.mocked(getDrillAuditEvents).mockResolvedValue([]);
  vi.mocked(cancelDrillAssignment).mockResolvedValue({ ...row, status: "cancelled" });
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });

describe("admin assignment APIs enforce real session role", () => {
  it.each(["anonymous", "user", "analyst"] as const)("denies %s for reads, activation and cancellation before database work", async role => {
    if (role !== "anonymous") cookie.value = await createSessionToken({ role, userId: "someone" });
    expect((await GET()).status).toBe(401);
    expect((await POST(request())).status).toBe(401);
    expect((await cancel(request(), { params: Promise.resolve({ id }) })).status).toBe(401);
    expect(listDrillAssignments).not.toHaveBeenCalled();
    expect(createDrillAssignment).not.toHaveBeenCalled();
    expect(cancelDrillAssignment).not.toHaveBeenCalled();
    expect(getDrillAuditEvents).not.toHaveBeenCalled();
  });
  it("allows only a server authenticated admin and only the approved scenario", async () => {
    cookie.value = await createSessionToken({ role: "admin", userId: "admin-one" });
    expect((await GET()).status).toBe(200);
    expect(await (await POST(request())).json()).toEqual({ id });
    expect(createDrillAssignment).toHaveBeenCalledWith("admin-one");
    expect((await POST(request({ scenario_version: "another.v1" }))).status).toBe(400);
    expect((await POST(request({ scenario_version: "staff_helpdesk.v1", role: "admin" }))).status).toBe(400);
    expect(createDrillAssignment).toHaveBeenCalledTimes(1);
  });
  it("cancels only pending work and reports races without unsafe errors", async () => {
    cookie.value = await createSessionToken({ role: "admin", userId: "admin-one" });
    expect(await (await cancel(request(), { params: Promise.resolve({ id }) })).json()).toEqual({ cancelled: true });
    expect(cancelDrillAssignment).toHaveBeenCalledWith(id, "admin-one");
    vi.mocked(cancelDrillAssignment).mockResolvedValueOnce(null);
    expect((await cancel(request(), { params: Promise.resolve({ id }) })).status).toBe(400);
    vi.mocked(createDrillAssignment).mockRejectedValueOnce(new Error("DATABASE-SECRET"));
    const failure = await POST(request());
    expect(failure.status).toBe(503); expect(await failure.text()).not.toContain("DATABASE-SECRET");
  });
});
