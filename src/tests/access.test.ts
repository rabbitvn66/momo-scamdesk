import { describe, expect, it } from "vitest";
import { decideAccess } from "@/lib/auth/access";
import { createSessionToken, verifySessionToken } from "@/lib/auth/session";

const TEST_SECRET = "test-secret-key-minimum-32-chars-long!!";

describe("decideAccess (role x path matrix)", () => {
  it.each([
    ["/", "anonymous", { action: "allow" }],
    ["/analyst/login", "anonymous", { action: "allow" }],
    ["/analyst", "anonymous", { action: "redirect", to: "/analyst/login?from=%2Fanalyst" }],
    ["/analyst/cases/x", "anonymous", { action: "redirect", to: "/analyst/login?from=%2Fanalyst%2Fcases%2Fx" }],
    ["/analyst", "user", { action: "redirect", to: "/analyst/login?from=%2Fanalyst" }],
    ["/analyst", "analyst", { action: "allow" }],
    ["/me", "anonymous", { action: "redirect", to: "/login?from=/me" }],
    ["/me", "analyst", { action: "redirect", to: "/analyst" }],
    ["/me", "user", { action: "allow" }],
    ["/login", "anonymous", { action: "allow" }],
    ["/report", "anonymous", { action: "allow" }],
  ] as const)("decideAccess(%s, %s)", (pathname, role, expected) => {
    expect(decideAccess(pathname, role)).toEqual(expected);
  });

  it("verifySessionToken hỗ trợ role user và từ chối token rác/sai secret", async () => {
    const token = await createSessionToken({ role: "user", userId: "demo-user-01" }, TEST_SECRET);
    const verified = await verifySessionToken(token, TEST_SECRET);
    expect(verified).toEqual({ role: "user", userId: "demo-user-01" });

    const bad = await verifySessionToken(token, "wrong-secret-key-minimum-32-chars!!");
    expect(bad).toEqual({ role: "anonymous" });
  });
});
