import { NextRequest } from "next/server";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, requireAdmin, requireAnalyst, requireUser, SESSION_COOKIE_NAME } from "@/lib/auth/session";

const cookieState = vi.hoisted(() => ({ token: undefined as string | undefined }));
const readDatabase = vi.hoisted(() => vi.fn(() => { throw new Error("Unauthorized DB access"); }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => name === "scamdesk_session" && cookieState.token ? { value: cookieState.token } : undefined }),
  headers: async () => new Headers(),
}));
vi.mock("@/lib/security/events", () => ({ recordSecurityEvent: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/db/client", () => ({
  db: new Proxy({}, { get: () => readDatabase }),
}));

const secret = "test-api-role-matrix-secret-at-least-32-characters";
const id = "00000000-0000-4000-8000-000000000001";
type Handler = (request: NextRequest, context: { params: Promise<{ id: string; pid: string }> }) => Promise<Response>;
type Route = Partial<Record<"GET" | "POST" | "PATCH", Handler>>;
const staffRoutes: { path: string; load: () => Promise<Route>; methods: (keyof Route)[] }[] = [
  { path: "/api/cases", load: () => import("@/app/api/cases/route"), methods: ["GET"] },
  { path: `/api/cases/${id}/links`, load: () => import("@/app/api/cases/[id]/links/route"), methods: ["GET", "POST"] },
  { path: `/api/cases/${id}/packages`, load: () => import("@/app/api/cases/[id]/packages/route"), methods: ["GET", "POST"] },
  { path: `/api/cases/${id}/packages/${id}`, load: () => import("@/app/api/cases/[id]/packages/[pid]/route"), methods: ["GET", "PATCH"] },
  { path: `/api/cases/${id}/indicators`, load: () => import("@/app/api/cases/[id]/indicators/route"), methods: ["POST"] },
  { path: "/api/health/details", load: () => import("@/app/api/health/details/route"), methods: ["GET"] },
  { path: "/api/advisories", load: () => import("@/app/api/advisories/route"), methods: ["GET", "POST"] },
  { path: "/api/advisories/suggestions", load: () => import("@/app/api/advisories/suggestions/route"), methods: ["GET"] },
  { path: `/api/advisories/${id}`, load: () => import("@/app/api/advisories/[id]/route"), methods: ["GET", "PATCH"] },
  { path: `/api/advisories/${id}/draft`, load: () => import("@/app/api/advisories/[id]/draft/route"), methods: ["POST"] },
  { path: `/api/advisories/${id}/publish`, load: () => import("@/app/api/advisories/[id]/publish/route"), methods: ["POST"] },
  { path: `/api/advisories/${id}/reject`, load: () => import("@/app/api/advisories/[id]/reject/route"), methods: ["POST"] },
  { path: `/api/advisories/${id}/archive`, load: () => import("@/app/api/advisories/[id]/archive/route"), methods: ["POST"] },
  { path: "/api/security/alerts", load: () => import("@/app/api/security/alerts/route"), methods: ["GET"] },
  { path: `/api/security/alerts/${id}`, load: () => import("@/app/api/security/alerts/[id]/route"), methods: ["GET", "PATCH"] },
  { path: `/api/security/alerts/${id}/note`, load: () => import("@/app/api/security/alerts/[id]/note/route"), methods: ["POST"] },
  { path: "/api/security/reports", load: () => import("@/app/api/security/reports/route"), methods: ["GET"] },
  { path: `/api/security/reports/${id}`, load: () => import("@/app/api/security/reports/[id]/route"), methods: ["GET", "PATCH"] },
];

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", secret);
  cookieState.token = undefined;
  readDatabase.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("Role isolation through actual signed session cookies", () => {
  it.each(["anonymous", "user", "analyst", "admin"] as const)("guards accept only their exact role: %s", async (role) => {
    if (role !== "anonymous") cookieState.token = await createSessionToken({ role, userId: `demo-${role}-01` }, secret);
    for (const [expectedRole, guard] of [["admin", requireAdmin], ["analyst", requireAnalyst], ["user", requireUser]] as const) {
      const result = await guard();
      if (role === expectedRole) expect(result).toEqual({ role, userId: `demo-${role}-01` });
      else expect(result).toBeInstanceOf(Response);
    }
    expect(SESSION_COOKIE_NAME).toBe("scamdesk_session");
    expect(readDatabase).not.toHaveBeenCalled();
  });
});

describe("Every staff API rejects other roles before accessing database", () => {
  for (const route of staffRoutes) {
    for (const method of route.methods) {
      it.each(["anonymous", "user", "admin"] as const)(`${method} ${route.path}: rejects %s`, async (role) => {
        if (role !== "anonymous") cookieState.token = await createSessionToken({ role, userId: `demo-${role}-01` }, secret);
        const handler = (await route.load())[method];
        expect(handler).toBeDefined();
        const response = await handler!(new NextRequest(`http://localhost${route.path}`, { method }), { params: Promise.resolve({ id, pid: id }) });
        expect(response.status).toBe(401);
        expect(readDatabase).not.toHaveBeenCalled();
      });
    }
  }
  it.each(["anonymous", "user", "admin"] as const)("case detail requires analyst or reporter capability: %s", async (role) => {
    if (role !== "anonymous") cookieState.token = await createSessionToken({ role, userId: `demo-${role}-01` }, secret);
    const { GET, PATCH } = await import("@/app/api/cases/[id]/route");
    const context = { params: Promise.resolve({ id }) };
    const detail = await GET(new NextRequest(`http://localhost/api/cases/${id}`), context);
    expect(detail.status).toBe(404);
    const edit = await PATCH(new NextRequest(`http://localhost/api/cases/${id}`, {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "analyst_update", status: "in_progress" }),
    }), context);
    expect(edit.status).toBe(401);
    expect(readDatabase).not.toHaveBeenCalled();
  });
  it.each(["anonymous", "analyst", "admin"] as const)("user profile rejects %s", async (role) => {
    if (role !== "anonymous") cookieState.token = await createSessionToken({ role, userId: `demo-${role}-01` }, secret);
    const { GET } = await import("@/app/api/me/route");
    expect((await GET()).status).toBe(401);
    expect(readDatabase).not.toHaveBeenCalled();
  });
});
