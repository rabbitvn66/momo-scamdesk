import { beforeEach, describe, expect, it, vi } from "vitest";
import { roleHome, type AccessRole } from "@/lib/auth/access";

const state = vi.hoisted(() => ({ role: "anonymous" as AccessRole }));
const readDatabase = vi.hoisted(() => vi.fn(() => { throw new Error("Unauthorized database read"); }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => ({ role: state.role }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error(`redirect:${url}`); },
  notFound: () => { throw new Error("not-found"); },
}));
vi.mock("@/lib/db/client", () => ({ db: new Proxy({}, { get: () => readDatabase }) }));

beforeEach(() => { readDatabase.mockClear(); });
const pages = [
  { path: "/analyst", run: async () => (await import("@/app/analyst/layout")).default({ children: null }) },
  { path: "/analyst/security", run: async () => (await import("@/app/analyst/security/page")).default({ searchParams: Promise.resolve({}) }) },
  { path: "/analyst/security/reports", run: async () => (await import("@/app/analyst/security/reports/page")).default() },
  { path: "/analyst/intel", run: async () => (await import("@/app/analyst/intel/page")).default() },
  { path: "/analyst/intel/id", run: async () => (await import("@/app/analyst/intel/[id]/page")).default({ params: Promise.resolve({ id: "id" }) }) },
];

describe("Server page guards precede database reads independently of middleware", () => {
  for (const page of pages) {
    it.each(["anonymous", "user", "admin"] as const)(`${page.path} rejects %s`, async (role) => {
      state.role = role;
      await expect(page.run()).rejects.toThrow(`redirect:${roleHome(role)}`);
      expect(readDatabase).not.toHaveBeenCalled();
    });
  }
  it.each(["anonymous", "analyst", "admin"] as const)("/me rejects %s", async (role) => {
    state.role = role;
    const page = await import("@/app/(public)/me/page");
    await expect(page.default()).rejects.toThrow(`redirect:${roleHome(role)}`);
    expect(readDatabase).not.toHaveBeenCalled();
  });
});
