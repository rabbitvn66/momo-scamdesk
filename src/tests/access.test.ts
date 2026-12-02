import { describe, expect, it } from "vitest";
import { decideAccess, roleHome, type AccessRole } from "@/lib/auth/access";
import { createSessionToken, verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { redirectForRole } from "@/lib/auth/redirect";

const TEST_SECRET = "test-secret-key-minimum-32-chars-long!!";
const roles: AccessRole[] = ["anonymous", "user", "analyst", "admin"];

describe("decideAccess (complete role x protected path matrix)", () => {
  for (const { owner, paths } of [
    { owner: "admin", paths: ["/admin", "/admin/results"] },
    { owner: "analyst", paths: ["/analyst", "/analyst/cases/x", "/practice"] },
    { owner: "user", paths: ["/me", "/me/profile"] },
  ] as const) {
    for (const path of paths) {
      it.each(roles)(`${path}: %s`, (role) => {
        expect(decideAccess(path, role)).toEqual(role === owner
          ? { action: "allow" }
          : { action: "redirect", to: role === "anonymous" ? `/login?from=${encodeURIComponent(path)}` : roleHome(role) });
      });
    }
  }
  it.each(roles)("public routes and legacy login: %s", (role) => {
    expect(decideAccess("/", role)).toEqual({ action: "allow" });
    expect(decideAccess("/report", role)).toEqual({ action: "allow" });
    expect(decideAccess("/login", role)).toEqual({ action: "allow" });
    expect(decideAccess("/analyst/login", role)).toEqual({ action: "redirect", to: "/login" });
  });

  it.each(["user", "analyst", "admin"] as const)("signed JWT supports %s without trusting client state", async (role) => {
    const token = await createSessionToken({ role, userId: `demo-${role}-01` }, TEST_SECRET);
    expect(await verifySessionToken(token, TEST_SECRET)).toEqual({ role, userId: `demo-${role}-01` });
    expect(await verifySessionToken(token, "wrong-secret-key-minimum-32-chars!!")).toEqual({ role: "anonymous" });
  });

  it("neutral cookie and role-scoped redirects", () => {
    expect(SESSION_COOKIE_NAME).toBe("scamdesk_session");
    expect(redirectForRole("user", "/analyst")).toBe("/me");
    expect(redirectForRole("analyst", "/admin")).toBe("/analyst");
    expect(redirectForRole("admin", "/analyst")).toBe("/admin");
    expect(redirectForRole("analyst", "/practice")).toBe("/practice");
    expect(redirectForRole("analyst", "/analyst/login")).toBe("/analyst");
    expect(redirectForRole("admin", "https://outside.example")).toBe("/admin");
  });
});
