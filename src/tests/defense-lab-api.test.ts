import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken } from "@/lib/auth/token";
import { GET, POST } from "@/app/api/admin/defense-lab/route";
import { POST as step } from "@/app/api/admin/defense-lab/runs/[id]/route";
import { POST as proposal } from "@/app/api/admin/defense-lab/proposals/route";
import { PATCH as review } from "@/app/api/admin/defense-lab/proposals/[id]/route";
import { readLabSnapshot } from "@/lib/db/queries/defense-lab";
import { createRun, executeStep, recordProposal, reviewProposal } from "@/lib/defense-lab/service";

const cookie = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => cookie.value ? { value: cookie.value } : undefined }) }));
vi.mock("@/lib/db/queries/defense-lab", () => ({ readLabSnapshot: vi.fn() }));
vi.mock("@/lib/defense-lab/service", () => ({ createRun: vi.fn(), executeStep: vi.fn(), recordProposal: vi.fn(), reviewProposal: vi.fn() }));
const id = "11111111-1111-4111-8111-111111111111";
const context = { params: Promise.resolve({ id }) };
const request = (body: unknown) => new Request("http://localhost/api/admin/defense-lab", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => {
  vi.resetAllMocks(); cookie.value = undefined;
  vi.stubEnv("SESSION_SECRET", "DEMO-defense-lab-session-32-characters-test");
  vi.mocked(readLabSnapshot).mockResolvedValue({ runs: [], proposals: [] });
});
afterEach(() => vi.unstubAllEnvs());

describe("Lab APIs check actual signed Admin role before all DB or engine work", () => {
  it.each(["anonymous", "user", "analyst"] as const)("rejects %s on every endpoint", async role => {
    if (role !== "anonymous") cookie.value = await createSessionToken({ role, userId: `DEMO-${role}` });
    const responses = [await GET(), await POST(request({})), await step(request({}), context), await proposal(request({})), await review(request({}), context)];
    expect(responses.map(response => response.status)).toEqual([401, 401, 401, 401, 401]);
    for (const response of responses) expect(await response.json()).toMatchObject({ error: { code: "unauthorized" } });
    for (const operation of [readLabSnapshot, createRun, executeStep, recordProposal, reviewProposal]) expect(operation).not.toHaveBeenCalled();
  });
  it("allows Admin and prevents arbitrary input/ground-truth injection", async () => {
    cookie.value = await createSessionToken({ role: "admin", userId: "DEMO-admin" });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect((await response.json()).fixtures).toHaveLength(36);
    expect((await POST(request({ mode: "rules", fixture_ids: ["DEMO-LAB-001"], expected: "high" }))).status).toBe(400);
    expect(createRun).not.toHaveBeenCalled();
    expect((await POST(request({ mode: "rules", fixture_ids: ["DEMO-LAB-001"] }))).status).toBe(200);
    expect(createRun).toHaveBeenCalledWith("DEMO-admin", "rules", ["DEMO-LAB-001"]);
  });
  it("rejects oversized bodies, malformed JSON and invalid IDs safely", async () => {
    cookie.value = await createSessionToken({ role: "admin", userId: "DEMO-admin" });
    expect((await POST(request({ value: "x".repeat(9000) }))).status).toBe(413);
    expect((await POST(new Request("http://localhost", { method: "POST", body: "{" }))).status).toBe(400);
    expect((await step(request({ fixture_id: "DEMO-LAB-001" }), { params: Promise.resolve({ id: "bad" }) })).status).toBe(400);
  });
  it("returns a controlled DB unavailable message without leaking errors or fake rows", async () => {
    cookie.value = await createSessionToken({ role: "admin", userId: "DEMO-admin" });
    vi.mocked(readLabSnapshot).mockRejectedValue(new Error("DEMO-private-connection"));
    const response = await GET();
    expect(response.status).toBe(503);
    const body = await response.text();
    expect(body).not.toContain("DEMO-private-connection");
    expect(body).not.toContain('"runs"');
  });
});
